import os

# main.py loads its settings when it is imported, and the key is required. The
# tests never reach the real provider (every one uses a mock transport), so a
# placeholder is enough, and CI has no backend/.env to supply one.
os.environ.setdefault("NVIDIA_API_KEY", "nvapi-placeholder-not-a-real-key")
