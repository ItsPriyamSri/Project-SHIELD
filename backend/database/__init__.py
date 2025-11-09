"""
MongoDB database module for SHIELD
"""

from .connection import connect_to_mongo, close_mongo_connection, get_database, mongodb
from .operations import DatabaseOperations
from .models import (
    UserModel,
    ContentFileModel,
    ScanSessionModel,
    ViolationModel,
    TakedownRequestModel
)

__all__ = [
    'connect_to_mongo',
    'close_mongo_connection',
    'get_database',
    'mongodb',
    'DatabaseOperations',
    'UserModel',
    'ContentFileModel',
    'ScanSessionModel',
    'ViolationModel',
    'TakedownRequestModel'
]