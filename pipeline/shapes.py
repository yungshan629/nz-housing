"""Map outlines shared by the pages that draw maps."""


def rings(geometry, digits=4):
    """Outer rings only, without slivers. Four digits is about 10 m."""
    parts = getattr(geometry, "geoms", [geometry])
    return [
        [[round(x, digits), round(y, digits)] for x, y in p.exterior.coords]
        for p in parts if p.geom_type == "Polygon" and p.area > 2e-6
    ]
