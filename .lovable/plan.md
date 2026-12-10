# Envelope Area Calculator

## Scope and assumption
Build a usable **building-envelope area calculator** on the home page, replacing the current placeholder. Since the envelope-type question was skipped, this plan assumes a rectangular building with a flat roof, not a paper mailing envelope.

## Calculator
- Inputs for building length, width, and wall height, with metres or feet selectable. Switching units converts existing measurements.
- Optional window and door rows with width, height, and quantity; rows can be added or removed.
- Immediate results for gross wall area, opening area, net opaque wall area, roof area, floor area, and total envelope area.
- A clearly separated opaque-envelope total deducts openings; the gross-envelope total retains them because windows and doors are also part of the envelope.
- Roof and floor inclusion controls make the total's boundaries explicit. No pitched roofs or irregular building geometry in this version.
- Blank inputs start empty, with a clear empty result state. Invalid measurements and openings exceeding gross wall area show errors rather than misleading totals.
- Reset clears measurements and restores defaults.

## Appearance
A clean architectural workspace with white and light-grey surfaces, charcoal typography, forest-green actions, and a contrasting opening-area accent. The calculator opens immediately, without a marketing page. Place measurements alongside an original labelled building diagram and a scannable area breakdown; stack these cleanly on phones. Use accessible labels, clear units, keyboard-friendly controls, and restrained motion.

## Technical implementation
- Keep the existing TanStack Start routing and put the calculator at `/`.
- Separate pure area and unit-conversion calculations from the input and results displays.
- Use the existing design-system controls and semantic colour tokens.
- Keep calculations in the browser; no account, Cloud connection, or saved-project feature is required.
- Add calculator-specific page titles, descriptions, and social metadata.

## Verification
- Test a 10 × 8 × 3 metre building: walls 108 m², roof 80 m², floor 80 m², gross total 268 m².
- Test a 2 × 1.5 metre window and a 1 × 2 metre door: openings 5 m², net walls 103 m², opaque total 263 m², gross total still 268 m².
- Test roof/floor exclusions, repeated openings, unit conversion, and invalid measurements.
- Run the relevant tests and verify measurement entry, opening deductions, unit switching, and reset in the live calculator on desktop and mobile.
