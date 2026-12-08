# TinySize

Static browser-based image compressor. No backend required.

## MVP features
- JPG, PNG, WebP input (max 20 MB)
- Target presets: 20 KB, 50 KB, 100 KB, 200 KB, 500 KB, 1 MB
- Custom target: 5–20,000 KB
- WebP, JPG, PNG output
- Local Canvas processing; no image upload to TinySize
- Responsive layout and supporting pages

## Before public launch
1. Add a real contact email to contact.html.
2. Choose the domain, then add canonical URLs and sitemap.xml.
3. Test on Android Chrome and desktop browsers, especially large files and transparent PNGs.
4. Review the privacy policy and add exact ad-provider and consent details before enabling ads.
5. Add advertising code only after approval. The ad area is currently an empty placeholder.

## Cloudflare
Connect this repository to Cloudflare Pages with the main branch and repository root as the output directory. No build step is needed. Cloudflare Git integration can deploy each push automatically.

## Known limitation
The first version adjusts encoding quality at the original image dimensions. If a very small target cannot be reached, it tells the user to choose a larger target or resize the image. PNG is lossless and is not guaranteed to shrink. Animated images and SVG are not supported.
