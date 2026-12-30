"""GAIA Framework: the reference implementation of the FRAMEWORK.md §4 and §5 equations.

    gaia.tables   loads data/*.csv, the single source of truth for every number
    gaia.engine   pure functions: energy, carbon, water, grade, flag, uncertainty

Standard library only. The web estimator (web/js/engine.js) and the workbook
formulas (build_workbook.py) implement the same equations, and
tests/test_engine.py fails when any of the three disagrees with this one.
"""

from .tables import VERSION, VERSION_DATE

__version__ = VERSION
__all__ = ["VERSION", "VERSION_DATE", "__version__"]
