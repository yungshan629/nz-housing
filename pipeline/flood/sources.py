"""The council flood layers on the flood page.

Only layers under a licence that lets us simplify and republish them (CC BY 4.0)
are listed. Checked December 2026 in each layer's own metadata. Left out:
Waikato and Greater Wellington regional councils (no derivatives), Northland
(non-commercial), and layers with no open licence, such as Wellington City's
and Otago Regional Council's. `where` picks the polygons to use.
"""

ARCGIS = "https://services{}.arcgis.com/{}/arcgis/rest/services/{}/FeatureServer/{}"

SOURCES = {
    "Auckland": [(ARCGIS.format(1, "n4yPwebTjJCmXB6W", "Flood_Plains", 0), "1=1")],
    "Christchurch": [("https://gis.ccc.govt.nz/server/rest/services/OpenData/WaterCharacteristic/FeatureServer/3", "1=1")],
    "Tauranga": [(
        "https://gis.tauranga.govt.nz/server/rest/services/fv_FloodRisk/MapServer/83",
        "FloodRiskClassification NOT LIKE '%Overland%'",
    )],
    "Queenstown-Lakes": [("https://gis.qldc.govt.nz/server/rest/services/Hazards/Flooding/FeatureServer/3", "1=1")],
    "Palmerston North": [(ARCGIS.format("", "Fv0Tvc98QEDvQyjL", "DISTRICTPLAN_FLOODPRONEAREAS", 0), "1=1")],
    "New Plymouth": [
        (ARCGIS.format(2, "JthOmqz8HxPqljUO", "OpenData_Strategy_DistrictPlan_PartOperative", layer), "1=1") for layer in (36, 42)
    ],
    "Nelson": [(ARCGIS.format(1, "Y4k7lyf2XTGeQC6V", "River_Catchment_Flood_Models_Hazards", 5), "1=1")],
    "Gisborne": [
        (ARCGIS.format(7, "8G10QCd84QpdcTJ9", "significant_flood_plains", 0), "1=1"),
        (ARCGIS.format(7, "8G10QCd84QpdcTJ9", "significant_flood_plains", 1), "ZONE NOT LIKE 'Hill%' AND ZONE NOT LIKE '%Evacuation'"),
    ],
    "Marlborough": [(  # "Level R" is land that would flood only if a stopbank failed
        "https://gis.marlborough.govt.nz/server/rest/services/OpenData/OpenData5/MapServer/7", "HazardStatus NOT LIKE 'Level R%'",
    )],
    "Taupō": [(ARCGIS.format(7, "S7DHOirgbYgdtrbR", "Flood_Hazard_Area_1_percent_AEP_NPS_view", 0), "1=1")],
    "Waipā": [(ARCGIS.format(9, "OsxSXqmTWVTZQ9ie", "Stormwater_Modelling_2019_Extent_Climate_Change", 0), "1=1")],
}

# Land the council says it has not modelled.
UNMODELLED = {
    "Christchurch": [("https://gis.ccc.govt.nz/server/rest/services/OpenData/WaterCharacteristic/FeatureServer/9", "1=1")],
}
