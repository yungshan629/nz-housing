"""Map outlines shared by the pages that draw maps."""


def rings(geometry):
    """Outer rings only, without slivers, rounded to about 10 m."""
    parts = getattr(geometry, "geoms", [geometry])
    return [
        [[round(x, 4), round(y, 4)] for x, y in p.exterior.coords]
        for p in parts if p.geom_type == "Polygon" and p.area > 2e-6
    ]
