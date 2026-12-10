# Daily poster design

The poster page (`/poster`) builds each PNG from these files. They stay the same until someone replaces them.

| File | What it is |
| --- | --- |
| `background.png` | The artwork, 1080×1080, without titles or times |
| `lettering.png` | Titles on a transparent background, 1080×1080 |
| `frame-mask.png` | White = area the colour themes may recolour, black = keep as designed |
| `digits.woff2` | Font for the times (Bodoni Moda SemiBold, SIL Open Font License) |
| `times/YEAR.json` | Colombo prayer times from ACJU, one file per year |

To add a new year, add its file in `times/`, for example `times/2027.json`.

To change the design, replace the files and keep the same names and sizes.
If the arches move, update `frame-mask.png` and `TIME_SLOTS` in `lib/poster.ts`.

## Admin page

`/admin` changes the design, numbers, colours and prayer times without editing these files.
It needs two things on Vercel: a Blob store connected to the project, and an `ADMIN_PASSWORD` setting of at least 10 characters.
If the Blob store was created as public, also set `POSTER_BLOB_ACCESS` to `public`.
