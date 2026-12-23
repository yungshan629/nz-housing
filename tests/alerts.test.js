/** The emails here are made up, in the layouts such alerts tend to use. No real alert or listing is copied. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { amount, forwardingRequest, readListings, senderOf } from '../worker/alerts.js';

const brief = homes => homes.map(({ address, price, bedrooms, link }) => [address, price, bedrooms, link]);

test('cards with the details under the address', () => {
  const card = (n, address, suburb, beds, price) => `
    <table><tr><td><a href="https://example.com/${n}?utm=x&amp;y=1"><img alt="${address}" src="x.jpg"></a></td></tr>
    <tr><td><a href="https://example.com/${n}?utm=x&amp;y=1">${address}</a></td></tr>
    <tr><td>${suburb}</td></tr>
    <tr><td><img alt="Bedrooms"> ${beds} <img alt="Bathrooms"> 1</td></tr><tr><td><b>${price}</b></td></tr></table>`;
  const html = `<style>.a{width:1 Main Road}</style><p>3 new listings under $1,000,000 with 3+ bedrooms</p>
    ${card(1, '12 Example Street', 'Henderson, Auckland', 3, 'Asking price $899,000')}
    ${card(2, '3/45 Sample Road', 'Papakura', 4, 'Auction')}
    ${card(3, '7A The Strand', 'Takapuna', 2, 'Enquiries over $1.2M')}
    <p>Example Limited, 2 Office Place, Auckland</p>`;
  const homes = readListings({ html });
  assert.deepEqual(brief(homes), [
    ['12 Example Street', 'Asking price $899,000', 3, 'https://example.com/1?utm=x&y=1'],
    ['3/45 Sample Road', 'Auction', 4, 'https://example.com/2?utm=x&y=1'],
    ['7A The Strand', 'Enquiries over $1.2M', 2, 'https://example.com/3?utm=x&y=1'],
  ]);
  assert.deepEqual(homes.map(home => home.place), ['Henderson, Auckland', 'Papakura', 'Takapuna']);
});

test('cards with the price above the address and bedrooms under it', () => {
  const card = (n, price, address, beds) => `<div>${price}</div><div><a href="https://example.com/${n}">${address}</a></div><div>${beds} bed · 1 bath</div>`;
  const html = card(1, '$750,000', '1 First Avenue, Avondale, Auckland', 2) + card(2, 'By negotiation', '2 Second Avenue, Avondale, Auckland', 3)
    + card(3, '$950,000', '3 Third Avenue, Avondale, Auckland', 4);
  assert.deepEqual(brief(readListings({ html })), [
    ['1 First Avenue, Avondale, Auckland', '$750,000', 2, 'https://example.com/1'],
    ['2 Second Avenue, Avondale, Auckland', 'By negotiation', 3, 'https://example.com/2'],
    ['3 Third Avenue, Avondale, Auckland', '$950,000', 4, 'https://example.com/3'],
  ]);
});

test('the search limits are not a price', () => {
  const html = '<p>Under $900,000, 3+ bedrooms</p><p>$600,000 to $900,000</p><div><a href="https://example.com/1">1 First Avenue, Avondale</a></div><div>4 bedrooms</div>';
  assert.deepEqual(brief(readListings({ html })), [['1 First Avenue, Avondale', null, 4, 'https://example.com/1']]);
});

test('plain text', () => {
  const text = 'New listing\n\nUnit 2, 10 Test Crescent, Massey\n3 bedrooms, 1 bathroom\nDeadline sale\nhttps://example.com/a\n';
  assert.deepEqual(brief(readListings({ text })), [['Unit 2, 10 Test Crescent, Massey', 'Deadline sale', 3, 'https://example.com/a']]);
});

test('an email without listings', () => {
  assert.deepEqual(readListings({ html: '<p>Your password was changed.</p><p>Example, 2 Office Place, Auckland</p>' }), []);
  assert.deepEqual(readListings({}), []);
});

test('prices', () => {
  const cases = { 'Asking price $899,000': 899000, 'Offers over $1.2M': 1200000, '$850k': 850000, '$1.05 million': 1050000, Auction: null, '$899,000 or near offer': 899000 };
  for (const [text, value] of Object.entries(cases)) assert.equal(amount(text), value, text);
  assert.equal(amount(null), null);
});

test('senders', () => {
  assert.equal(senderOf('alerts@email.trademe.co.nz'), 'Trade Me');
  assert.equal(senderOf('Someone@RealEstate.co.nz'), 'realestate.co.nz');
  assert.equal(senderOf('alerts@nottrademe.co.nz'), null);
  assert.equal(senderOf('alerts@trademe.co.nz.example.com'), null);
  assert.equal(senderOf(''), null);
});

test('Gmail asking to confirm forwarding', () => {
  const email = { from: 'forwarding-noreply@google.com', subject: '(#123456789) Gmail Forwarding Confirmation', text: 'open\nhttps://mail-settings.google.com/mail/vf-abc\n' };
  assert.deepEqual(forwardingRequest(email), { code: '123456789', link: 'https://mail-settings.google.com/mail/vf-abc' });
  assert.equal(forwardingRequest({ ...email, from: 'someone@example.com' }), null);
});
