# Daily poster design

The poster page (`/poster`) builds each PNG from these files. They stay the same until someone replaces them.

| File | What it is |
| --- | --- |
| `background.png` | The artwork, 1080×1080, without titles or times |
| `lettering.png` | Titles on a transparent background, 1080×1080 |
| `frame-mask.png` | White = area the colour themes may recolour, black = keep as designed |
| `digits.woff2` | Font for the times (Bodoni Moda, SIL Open Font License) |

To change the design, replace the files and keep the same names and sizes.
If the arches move, update `frame-mask.png` and `TIME_SLOTS` in `lib/poster.ts`.
