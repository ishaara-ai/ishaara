import pytest

from sarvam import log


@pytest.fixture
def logged(monkeypatch):
    """The lines logged during the test."""
    lines = []
    monkeypatch.setattr(log, "info", lines.append)
    return lines
