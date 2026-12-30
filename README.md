# Sweaterify

[![CI](https://github.com/VuMadeIt/sweatertexture/actions/workflows/ci.yml/badge.svg)](https://github.com/VuMadeIt/sweatertexture/actions/workflows/ci.yml)

Turn any image into a Christmas sweater. Every square of the grid becomes a knit stitch.

**[Try it at sweaterify.vercel.app](https://sweaterify.vercel.app)**

![The word Noel knitted in white on red](docs/sweaterify.jpg)

## The problem

Most "knit" filters lay a wool texture over a picture. Real knitting is a grid, one colour per stitch, so Sweaterify rebuilds the image stitch by stitch.

## Features

- Upload an image and see it knitted
- Adjust stitch size, and how strongly the design is picked out from its background
- Keep the image's colours or choose one yarn colour
- Knitted, flat or transparent background
- Copy the result, or download the design or the background as a PNG

## How it works

1. `cells.js` averages the colour inside each grid square, weighted by opacity.
2. Squares that differ enough from the corner colours count as the design.
3. `stitch.js` draws a stitch in each square's colour.

## Built with

Plain JavaScript, HTML and CSS. No framework and no build step.

## Run it

```bash
npm run dev          # http://localhost:5188
npm test
```

## License

[MIT](LICENSE)
