# Layout of the macOS install window, read by dmgbuild (see release.yml's "Build the .dmg").
#
# Not Tauri's own .dmg: that arranges the window by controlling Finder, which it skips on a CI machine, so
# releases had a bare window with Applications left of the app. It also shows `bundle.licenseFile` as a window
# full of raw Markdown that has to be agreed to first. dmgbuild writes the layout into the file itself.
#
#   dmgbuild -s src-tauri/dmg/settings.py -D app="<path>/Steam Game Idler.app" "Steam Game Idler" out.dmg
# Run it from the root of the repo.
import os.path

app = defines["app"]  # noqa: F821 - given by dmgbuild

format = "UDZO"
files = [app]
symlinks = {"Applications": "/Applications"}
icon = "src-tauri/icons/icon.icns"

# dmgbuild adds background@2x.png by itself
background = "src-tauri/dmg/background.png"
# The top left 660x400 of the picture, plus the title bar
window_rect = ((200, 200), (660, 432))
default_view = "icon-view"
show_status_bar = False
show_tab_view = False
show_toolbar = False
show_pathbar = False
show_sidebar = False
arrange_by = None
icon_size = 112
text_size = 13
icon_locations = {os.path.basename(app): (165, 180), "Applications": (495, 180)}
