# George Scene Workshop (`/build/`)

Static page for testing original SVG overlays over George at Hastings House (`/#hastings-george`) with no backend, account, AI service, or local storage.

## Usage
1. Open `/build/` and write original SVG markup (`viewBox="0 0 360 400"`, including native `<animateTransform>` / `<animate>` / `<animateMotion>` or safe CSS `@keyframes`).
2. Select **Build preview** to validate and render the SVG over the 360 × 400 scene without leaving the editor.
3. Select **Open preview** or copy **Complete preview URL** (`/build/#p1.z...` or `#p1.u...`). Opening that link in a fresh browser auto-opens preview mode with **Edit / rebuild**.

## Safety & Limitations
- **Image-only boundary:** Browser `DOMParser('image/svg+xml')` rejects malformed XML, `DOCTYPE`, processing instructions, scripts, `on*` handlers, `<a>`, `<foreignObject>`, `<image>`, and external `href` / `url(...)`. Artwork renders strictly via `<img src="data:image/svg+xml;base64,...">` with `pointer-events: none` and page CSP (`object-src 'none'`, `script-src 'self'`).
- **2D screen overlay:** The overlay is illustrative and stays fixed to the 360 × 400 iframe while the underlying 3D map remains interactive.
- **Size & link limits:** Max 16,384 bytes UTF-8 SVG and 12,000-character URL fragment (`deflate` compressed with a checksum via `CompressionStream` / bounded `DecompressionStream`, uncompressed fallback without a checksum if compression is unavailable). Artwork exists only in the URL fragment.
