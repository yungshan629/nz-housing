"""One spelling for each area across the sales, police and boundary files."""
import unicodedata

# These districts share a name with the larger region around them, so they keep "District".
SHARED_WITH_REGION = {"Waikato District", "Southland District"}

# Some files leave out the macrons that others use.
SPELLINGS = {
    "Kaikoura": "Kaikōura", "Kapiti Coast": "Kāpiti Coast", "Manawatu": "Manawatū", "Taupo": "Taupō",
    "Waipa": "Waipā", "Opotiki": "Ōpōtiki", "Otorohanga": "Ōtorohanga", "Whakatane": "Whakatāne", "Whangarei": "Whangārei",
    "Wanganui": "Whanganui",  # the old spelling, still in the police file
}


def district_name(name):
    if name in SHARED_WITH_REGION:
        return name
    short = name.removesuffix(" District").removesuffix(" City")
    return SPELLINGS.get(short, short)


def board_name(name):
    """The sales data calls Aotea/Great Barrier "Great Barrier"."""
    return name.removesuffix(" Local Board Area").removeprefix("Aotea/")


def plain(name):
    """The name without macrons, for matching with the police file."""
    text = unicodedata.normalize("NFD", name)
    return "".join(c for c in text if unicodedata.category(c) != "Mn")
