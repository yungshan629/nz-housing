"""One spelling for each area across the sales data and the boundaries."""

# These districts share a name with the larger region around them, so they keep "District".
SHARED_WITH_REGION = {"Waikato District", "Southland District"}

# The boundary file leaves out the macrons that the sales data uses.
MACRONS = {
    "Kaikoura": "Kaikōura", "Kapiti Coast": "Kāpiti Coast", "Manawatu": "Manawatū", "Taupo": "Taupō",
    "Waipa": "Waipā", "Whakatane": "Whakatāne", "Whangarei": "Whangārei",
}


def district_name(name):
    if name in SHARED_WITH_REGION:
        return name
    short = name.removesuffix(" District").removesuffix(" City")
    return MACRONS.get(short, short)


def board_name(name):
    """The sales data calls Aotea/Great Barrier "Great Barrier"."""
    return name.removesuffix(" Local Board Area").removeprefix("Aotea/")
