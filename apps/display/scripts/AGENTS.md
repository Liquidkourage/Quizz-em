# apps/display/scripts

Offline generators for display images and mockups. They are not part of the build and are run by hand.

- `extract-welcome-assets.py`, `generate-welcome-background.py`: welcome-screen artwork.
- `prepare-*.py`: prepare source images for `public/`.
- `render-*.py`: render mockups.
- `print-floor-layouts.mjs`: prints venue floor layouts for review.

The Python scripts need extra packages (such as Pillow) that are not in `package.json`. Outputs go into
`../public/` and are committed. Do not run these in CI.
