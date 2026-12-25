"""Where the source data lives and where the game assets go."""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
MH = os.environ.get('MAKEHUMAN_DATA', '/usr/share/makehuman/data').rstrip('/') + '/'
CMU = os.environ.get('CMU_MOCAP', os.path.join(HERE, 'cmu-mocap/data')).rstrip('/') + '/'
WORK = os.path.join(HERE, 'work') + '/'
OUT = os.path.join(HERE, '../../dist/assets') + '/'
os.makedirs(WORK, exist_ok=True)
