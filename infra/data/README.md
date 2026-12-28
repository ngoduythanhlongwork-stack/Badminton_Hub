# Pilot data

## `hcm-pilot-venues.csv`

Badminton venues in Ho Chi Minh City for the pilot (D-31), one row per venue, loaded with
`cmd/import-venues` (see `src/backend/README.md`). The file starts with a byte-order mark so that
spreadsheet programs read the Vietnamese text correctly; the import accepts it.

Where each column comes from:

- **Name, address, opening hours, price, court count**: read on 2026-12-28 from the per-district
  round-up articles of mia.vn (dated 2026-04-22 to 2026-05-16); `source` links the article and
  `source_date` is its date. Nobody has confirmed these with the venues. Where the same site gives two
  different values, the district article wins and `notes` records the other value.
- **`area`**: the district name people used before 1 July 2025 (Quận 10, Bình Thạnh...). The city has had
  no districts since then, but players still search by these names, and recommendations match a player's
  area to a venue's area by exact name.
- **`price_amount`**: the lowest hourly price the article gives, in đồng; `notes` has the full range.
- **`latitude`, `longitude`**: looked up with OpenStreetMap's Nominatim, © OpenStreetMap contributors
  (ODbL). A result is kept only when it agrees with the address; `coordinate_precision` says how:
  `địa điểm trên bản đồ` (the venue itself), `số nhà` (the house number on that street), or
  `đường, đúng phường` (a point on that street inside the ward the address names, which can be several
  hundred metres from the door). Other values mean no coordinates were kept.
- **`load`**: `yes` when the row has everything a published venue needs and no open doubt; `no` rows say
  what is missing at the start of `notes`.

To add or fix a venue, edit the row, keep one source per row, and run the import again. A venue already in
the catalogue under the same name and address is left as it is, so renaming a loaded venue here creates a
second one: rename it in the admin console instead.
