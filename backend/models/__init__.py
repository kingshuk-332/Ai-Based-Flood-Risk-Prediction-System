"""ORM models package — import all models here so Base.metadata sees them."""
from backend.models.user import User
from backend.models.district import District
from backend.models.station import Station
from backend.models.reading import WaterLevelReading
from backend.models.alert import Alert
from backend.models.flood_event import FloodEvent
from backend.models.shelter import Shelter
from backend.models.hospital import Hospital

from backend.models.system_config import SystemConfig

__all__ = [
    "User", "District", "Station", "WaterLevelReading",
    "Alert", "FloodEvent", "Shelter", "Hospital", "SystemConfig",
]

