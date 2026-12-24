/** Keeps the visitor's sales in this browser. A database, because thousands of sales do not fit in localStorage. */
const NAME = 'sales', KEY = 'all';

function open() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(NAME);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function use(mode, action) {
  const database = await open();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(NAME, mode), request = action(transaction.objectStore(NAME));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export const loadSales = () => use('readonly', store => store.get(KEY));
export const saveSales = sales => use('readwrite', store => store.put(sales, KEY));
export const clearSales = () => use('readwrite', store => store.delete(KEY));
