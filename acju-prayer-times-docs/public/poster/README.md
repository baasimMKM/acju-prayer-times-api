# Daily poster design

The poster page (`/poster`) builds each PNG from these files. They stay the same until someone replaces them.

| File | What it is |
| --- | --- |
| `background.png` | The artwork, 1080×1080, without titles or times |
| `arches.png` | The stone arches on their own, which change colour daily |
| `sky.png` | Slight shading behind the times |
| `lettering.png` | Titles on a transparent background |
| `digits.woff2`, `fonts/` | Fonts for the times and text (SIL Open Font License) |
| `times/YEAR.json` | Colombo prayer times from ACJU, one file per year |

These are the original design. Admins change designs on the admin page instead of editing these files.

## Admin page

`/admin` changes the layers, colours and prayer times without editing these files.
It needs two things on Vercel: a Blob store connected to the project, and an `ADMIN_PASSWORD` setting of at least 10 characters.
If the Blob store was created as public, also set `POSTER_BLOB_ACCESS` to `public`.
