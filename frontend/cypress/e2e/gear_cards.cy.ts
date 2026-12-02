import { listingUnits } from '../support/listing'
import { GEAR_TYPES } from '../support/gear_types'
import { RED_600 } from '../support/colors'
import { imageFilesFor, loadImageManifest } from '../support/images'

// The media manifest, from the API: every lookup below reads it.
before(() => {
  loadImageManifest()
})

// Tests the visual anatomy of a gear card against the docs/DESIGN.md spec.
// Runs for every gear type using real backend data to pick representative items.

GEAR_TYPES.forEach(({ slug, apiPath, label, hasISA }) => {
  describe(`Gear card anatomy — ${label}`, () => {
    let firstItem: Record<string, unknown>

    before(() => {
      // The listing defaults to alphabetical-by-name order, so the first card is
      // the name-first item across the whole dataset — not the API's first row.
      cy.fetchAllItems(apiPath).then((all) => {
        firstItem = [...(all as Record<string, unknown>[])].sort((a, b) =>
          String(a.name).localeCompare(String(b.name), undefined, { numeric: true }),
        )[0]
      })
    })

    beforeEach(() => {
      cy.visit(`/${slug}`)
    })

    // ── Required elements on every card ──────────────────────────────────────

    it('shows the brand name above the product name', () => {
      cy.get('[data-cy="gear-card"]').first()
        .find('[data-cy="gear-card-brand"]')
        .should('be.visible')
        .and('contain.text', firstItem.brand_name as string)
    })

    it('shows the product name as a link', () => {
      cy.get('[data-cy="gear-card"]').first()
        .find('[data-cy="gear-card-name"]')
        .should('be.visible')
        .and('contain.text', firstItem.name as string)
        .and('have.attr', 'href')
    })

    it('shows an inline specs row', () => {
      cy.get('[data-cy="gear-card"]').first()
        .find('[data-cy="gear-card-specs"]')
        .should('exist')
    })

    // Save and Alert were removed: they had no handler and no state behind
    // them. The card's outbound action is the product link, which is present
    // only when the item records one (roughly half the catalogue does).
    it('has no dead Save or Alert buttons', () => {
      cy.get('[data-cy="btn-save"]').should('not.exist')
      cy.get('[data-cy="btn-alert"]').should('not.exist')
    })

    it('links out to the product page, safely, wherever one is recorded', () => {
      cy.fetchAllItems(apiPath).then((all) => {
        const urls = new Set(all.map((i) => i.product_url).filter(Boolean))
        if (urls.size === 0) return // nothing of this type records a link

        cy.get('[data-cy="btn-product"]').should('have.length.greaterThan', 0)
        cy.get('[data-cy="btn-product"]').each(($a) => {
          // Every link points at a URL the API actually served — no invented
          // hrefs, and no link left behind on an item whose URL was removed.
          expect(urls.has($a.attr('href'))).to.equal(true)
          expect($a.attr('target')).to.equal('_blank')
          // noopener matters: these go to third-party manufacturer sites, which
          // must not get a handle on our window through window.opener.
          expect($a.attr('rel')).to.contain('noopener')
        })
      })
    })

    it('omits the link entirely on items with no product URL', () => {
      cy.fetchAllItems(apiPath).then((all) => {
        // Per card, not per row: a product group's card carries no outbound
        // link (it would go to one shop of several), so count listing units.
        const withUrl = listingUnits(all as Record<string, unknown>[]).filter((i) => i.product_url).length
        // A dead or disabled button would be the same furniture we just removed.
        cy.get('[data-cy="btn-product"]').should('have.length', withUrl)
      })
    })

    it('shows a Compare button', () => {
      cy.get('[data-cy="gear-card"]').first()
        .find('[data-cy="btn-compare"]').should('be.visible')
    })

    // ── Price: shown only when non-null ───────────────────────────────────────
    // Presence/absence only. What the price SAYS — the display currency, the ≈
    // prefix, the /m suffix, data-price-base — belongs to currency.cy.ts. These
    // two hold whatever currency is selected, which is why they assert no text.

    it('shows the price in amber when the item has a price', () => {
      cy.fetchAllItems(apiPath).then((all) => {
        // An ungrouped row: listingUnits() prices a group from price_base, which
        // the page computes and API rows do not carry.
        const withPrice = (all as Record<string, unknown>[]).find(i => i.price != null && !i.product_group)
        if (!withPrice) return

        cy.get('[data-cy="gear-card"]')
          .contains('[data-cy="gear-card-name"]', withPrice.name as string)
          .closest('[data-cy="gear-card"]')
          .find('[data-cy="gear-card-price"]')
          .should('be.visible')
      })
    })

    it('omits the price element entirely when price is null', () => {
      cy.fetchAllItems(apiPath).then((all) => {
        const noPrice = (all as Record<string, unknown>[]).find(i => i.price == null && !i.product_group)
        if (!noPrice) return

        cy.get('[data-cy="gear-card"]')
          .contains('[data-cy="gear-card-name"]', noPrice.name as string)
          .closest('[data-cy="gear-card"]')
          .find('[data-cy="gear-card-price"]')
          .should('not.exist')
      })
    })

    // ── ISA Approved badge: shown only when isa_certified is true ────────────

    if (hasISA) {
      it('shows the ISA Approved badge on certified items', () => {
        cy.fetchAllItems(apiPath).then((all) => {
          const certified = listingUnits(all as Record<string, unknown>[]).find(i => i.isa_certified === true)
          if (!certified) return

          cy.get('[data-cy="gear-card"]')
            .contains('[data-cy="gear-card-name"]', certified.name as string)
            .closest('[data-cy="gear-card"]')
            .find('[data-cy="isa-approved-badge"]')
            .should('be.visible')
        })
      })

      it('does not show an ISA badge on non-certified items', () => {
        cy.fetchAllItems(apiPath).then((all) => {
          const notCertified = listingUnits(all as Record<string, unknown>[]).find(i => i.isa_certified === false)
          if (!notCertified) return

          cy.get('[data-cy="gear-card"]')
            .contains('[data-cy="gear-card-name"]', notCertified.name as string)
            .closest('[data-cy="gear-card"]')
            .find('[data-cy="isa-approved-badge"]')
            .should('not.exist')
        })
      })
    }

    if (!hasISA) {
      it('never shows an ISA badge (this type has no isa_certified field)', () => {
        cy.get('[data-cy="gear-card"]').first()
          .find('[data-cy="isa-approved-badge"]')
          .should('not.exist')
      })
    }

    // ── Navigation from card ──────────────────────────────────────────────────

    it('navigates to the detail page when the product name is clicked', () => {
      cy.get('[data-cy="gear-card"]').first()
        .find('[data-cy="gear-card-name"]').click()
      cy.url().should('match', new RegExp(`/${slug}/\\d+`))
    })

    it('all cards link to detail URLs with the correct gear-type segment', () => {
      cy.get('[data-cy="gear-card"]').each(($card) => {
        cy.wrap($card).find('[data-cy="gear-card-name"]')
          .should('have.attr', 'href')
          .and('include', `/${slug}/`)
      })
    })

    // ── Card accessibility & interaction ─────────────────────────────────────
    // CSS :hover pseudo-state is not reliably triggerable in Cypress (pointer
    // events don't activate CSS :hover). Shadow-on-hover is tested by visual
    // regression tools, not E2E. Instead, assert the card is keyboard-reachable
    // and that the primary action (clicking the name link) works.

    it('the product name link is keyboard-focusable', () => {
      cy.get('[data-cy="gear-card"]').first()
        .find('[data-cy="gear-card-name"]')
        .focus()
        .should('be.focused')
    })

    it('the Compare button is keyboard-focusable', () => {
      cy.get('[data-cy="gear-card"]').first().within(() => {
        cy.get('[data-cy="btn-compare"]').focus().should('be.focused')
      })
    })
  })
})

// ── Weight in the inline specs row ────────────────────────────────────────────
// Webbing only. Weight (g/m) is a primary quick-compare spec for webbing, so it
// sits in the card's inline row between width and breaking strength. Other types
// keep weight on the detail spec sheet only. Unit is `g/m` to match specRows.ts
// and the range filter — the webbing model stores grams per meter.

describe('Card inline weight — Webbings', () => {
  let withWeight: Record<string, unknown> | undefined
  let withoutWeight: Record<string, unknown> | undefined

  const cardFor = (id: unknown) =>
    cy.get(`[data-cy="gear-card"]:has([data-cy="gear-card-name"][href="/webbings/${id}"])`)

  before(() => {
    cy.fetchAllItems('webbing').then((all) => {
      const items = all as Record<string, unknown>[]
      withWeight = items.find(i => i.weight != null)
      withoutWeight = items.find(i => i.weight == null)
    })
  })

  beforeEach(() => {
    cy.visit('/webbings')
  })

  it('shows the weight with a g/m unit when the webbing has one', () => {
    if (!withWeight) return
    cardFor(withWeight.id)
      .find('[data-cy="gear-card-specs"]')
      .should('contain.text', `${withWeight.weight} g/m`)
  })

  it('omits the weight segment — with no empty separator — when weight is null', () => {
    if (!withoutWeight) return
    cardFor(withoutWeight.id)
      .find('[data-cy="gear-card-specs"]')
      .should('not.contain.text', 'g/m')
      .invoke('text')
      .should('not.match', /·\s*·/)
  })

  it('orders weight after width and before breaking strength', () => {
    // Needs an item carrying all three so the relative order is observable.
    cy.fetchAllItems('webbing').then((all) => {
      const full = (all as Record<string, unknown>[]).find(
        i => i.weight != null && i.width != null && i.breaking_strength != null,
      )
      if (!full) return
      cardFor(full.id)
        .find('[data-cy="gear-card-specs"]')
        .invoke('text')
        .then((text) => {
          expect(text.indexOf(`${full.width} mm`)).to.be.lessThan(text.indexOf(`${full.weight} g/m`))
          expect(text.indexOf(`${full.weight} g/m`))
            .to.be.lessThan(text.indexOf(`${full.breaking_strength} kN`))
        })
    })
  })
})

// Weight stays off the inline row for every other type — it is not a primary
// quick-compare spec there, and those cards have more relevant specs to show.
GEAR_TYPES.filter(g => g.slug !== 'webbings').forEach(({ slug, label }) => {
  describe(`Card inline weight — ${label} (not shown)`, () => {
    it('does not put a g/m weight in the inline specs row', () => {
      cy.visit(`/${slug}`)
      cy.get('[data-cy="gear-card"]').should('exist')
      cy.get('[data-cy="gear-card-specs"]').each(($row) => {
        expect($row.text()).to.not.contain('g/m')
      })
    })
  })
})

// ── Width range in the inline specs row ───────────────────────────────────────
// Weblocks accept a BAND of webbing widths, so the card's width segment must be
// the whole band ("24–26 mm"), not `width_min` alone — a lock printed as "24 mm"
// reads as "24 mm only", which is exactly the wrong conclusion for a buyer with
// 25 mm webbing. Collapses to a single figure when the bounds coincide (or there
// is no max) so a genuinely single-width lock is not dressed up as a range.
// The formatting rule itself is unit-tested in tests/unit/format.test.ts.

describe('Card inline width range — Weblocks', () => {
  let ranged: Record<string, unknown> | undefined
  let single: Record<string, unknown> | undefined

  const cardFor = (id: unknown) =>
    cy.get(`[data-cy="gear-card"]:has([data-cy="gear-card-name"][href="/weblocks/${id}"])`)

  before(() => {
    cy.fetchAllItems('weblock').then((all) => {
      const items = all as Record<string, unknown>[]
      ranged = items.find(i => i.width_max != null && i.width_max !== i.width_min)
      single = items.find(i => i.width_max == null || i.width_max === i.width_min)
    })
  })

  beforeEach(() => {
    cy.visit('/weblocks')
  })

  it('shows both bounds when the lock takes a range of widths', () => {
    if (!ranged) return
    cardFor(ranged.id)
      .find('[data-cy="gear-card-specs"]')
      .should('contain.text', `${ranged.width_min}–${ranged.width_max} mm`)
  })

  it('does not show the minimum on its own', () => {
    if (!ranged) return
    cardFor(ranged.id)
      .find('[data-cy="gear-card-specs"]')
      .invoke('text')
      // "24 mm" must not appear unattached to its upper bound.
      .should('not.match', new RegExp(`(^|[^–\\d])${ranged.width_min} mm`))
  })

  it('collapses to one figure when min and max coincide', () => {
    if (!single) return
    cardFor(single.id)
      .find('[data-cy="gear-card-specs"]')
      .should('contain.text', `${single.width_min} mm`)
      .and('not.contain.text', `${single.width_min}–`)
  })

  it('keeps the width between the material and the breaking strength', () => {
    cy.fetchAllItems('weblock').then((all) => {
      const full = (all as Record<string, unknown>[]).find(
        i => i.material != null && i.width_max != null && i.breaking_strength != null,
      )
      if (!full) return
      cardFor(full.id)
        .find('[data-cy="gear-card-specs"]')
        .invoke('text')
        .then((text) => {
          const width = text.indexOf(`${full.width_min}`)
          // `material` is a list (titanium frame + steel pins); the card joins it
          // with " + ". String(array) would be "Titanium,Steel", find nothing,
          // and pass on the -1 — a weaker check that looks green.
          const material = (full.material as string[]).join(' + ')
          expect(text.indexOf(material)).to.be.at.least(0)
          expect(text.indexOf(material)).to.be.lessThan(width)
          expect(width).to.be.lessThan(text.indexOf(`${full.breaking_strength} kN`))
        })
    })
  })
})

// ── ISA class letter on the card ──────────────────────────────────────────────
// [data-cy="isa-class-pill"] is the ISA class of a CERTIFIED webbing, and
// webbing only (see src/components/gear/IsaStatusLabel.tsx). It is `isa_class`
// from the API: the certificate's own letter, else the loader's
// strength-derived one. An uncertified webbing never shows a letter, and there
// is no longer a strength-based "Not for Highline" pill of any kind.

describe('Card ISA class letter — Webbings', () => {
  let certified: Record<string, unknown> | undefined
  let uncertified: Record<string, unknown> | undefined

  const cardFor = (id: unknown) =>
    cy.get(`[data-cy="gear-card"]:has([data-cy="gear-card-name"][href="/webbings/${id}"])`)

  before(() => {
    cy.fetchAllItems('webbing').then((all) => {
      const items = all as Record<string, unknown>[]
      certified = items.find(i => i.isa_certified === true && typeof i.isa_class === 'string')
      uncertified = items.find(i => i.isa_certified !== true)
    })
  })

  beforeEach(() => {
    cy.visit('/webbings')
  })

  it('shows the letter on a certified webbing', () => {
    expect(certified, 'a certified webbing with a class').to.be.an('object')
    cardFor(certified!.id)
      .find('[data-cy="isa-class-pill"]')
      .should('be.visible')
      .and('have.attr', 'data-isa-class', String(certified!.isa_class))
      .and('contain.text', String(certified!.isa_class))
  })

  it('shows no letter on an uncertified webbing', () => {
    if (!uncertified) return
    cardFor(uncertified.id).within(() => {
      cy.get('[data-cy="isa-class-pill"]').should('not.exist')
      cy.get('[data-cy="isa-not-certified-pill"]').should('be.visible')
    })
  })

  it('shows a letter only on cards that carry the ISA stamp', () => {
    cy.get('[data-cy="gear-card"]').should('exist')
    cy.get('[data-cy="gear-card"]').each(($card) => {
      if ($card.find('[data-cy="isa-class-pill"]').length === 0) return
      expect($card.find('[data-cy="isa-approved-badge"]').length, 'stamp beside the letter')
        .to.be.greaterThan(0)
    })
  })

  it('overlays the letter on the top-right of the image area', () => {
    if (!certified) return
    cardFor(certified.id).within(() => {
      cy.get('[data-cy="gear-card-image-area"]').then(($area) => {
        cy.get('[data-cy="isa-class-pill"]').then(($pill) => {
          const area = $area[0].getBoundingClientRect()
          const pill = $pill[0].getBoundingClientRect()
          // Inside the image area …
          expect(pill.top).to.be.gte(area.top)
          expect(pill.bottom).to.be.lte(area.bottom)
          // … pinned to the right half and the top half of it.
          expect(pill.left).to.be.gt(area.left + area.width / 2)
          expect(pill.right).to.be.lte(area.right)
          expect(pill.top).to.be.lt(area.top + area.height / 2)
        })
      })
    })
  })

  // Left of the stamp, not under it: stacked below, the letter sat behind the
  // carousel's right arrow, which is centred in the image band.
  it('puts the class letter to the left of the ISA stamp, clear of the carousel arrows', () => {
    if (!certified) return
    cardFor(certified.id).within(() => {
      cy.get('[data-cy="isa-approved-badge"]').then(($badge) => {
        cy.get('[data-cy="isa-class-pill"]').then(($pill) => {
          const stamp = $badge[0].getBoundingClientRect()
          const pill = $pill[0].getBoundingClientRect()
          expect(pill.right).to.be.lte(stamp.left + 1)
          // Beside the stamp, not below it.
          expect(pill.top).to.be.lt(stamp.bottom)
        })
      })
      cy.get('[data-cy="gear-card-image-area"]').then(($area) => {
        cy.get('[data-cy="isa-class-pill"]').then(($pill) => {
          const area = $area[0].getBoundingClientRect()
          // The arrows are h-9 (36px) centred vertically: keep above them.
          const arrowTop = area.top + area.height / 2 - 18
          expect($pill[0].getBoundingClientRect().bottom).to.be.lte(arrowTop)
        })
      })
    })
  })
})

// Only webbing carries a class letter.
GEAR_TYPES.filter(g => g.slug !== 'webbings').forEach(({ slug, label }) => {
  describe(`Card ISA class letter — ${label} (none expected)`, () => {
    it('never renders a class letter', () => {
      cy.visit(`/${slug}`)
      cy.get('[data-cy="gear-card"]').should('exist')
      cy.get('[data-cy="isa-class-pill"]').should('not.exist')
    })
  })
})

// ── Card image carousel ───────────────────────────────────────────────────────
// A card shows EVERY image the manifest holds for that product, not just the
// primary one: dots (one per image) plus prev/next controls, wrapping in both
// directions. Products with a single image get no carousel chrome at all.
// Expected image sets come from the manifest (cypress/support/images.ts) so the
// assertions are anchored to the real image library, not to the DOM's own claim.

GEAR_TYPES.forEach(({ slug, apiPath, label }) => {
  describe(`Card image carousel — ${label}`, () => {
    let multi: { item: Record<string, unknown>; files: string[] } | undefined
    let single: { item: Record<string, unknown>; files: string[] } | undefined

    // Exact card lookup by detail href — a `contains(name)` match would pick the
    // wrong product whenever one name is a substring of another.
    const cardFor = (id: unknown) =>
      cy.get(`[data-cy="gear-card"]:has([data-cy="gear-card-name"][href="/${slug}/${id}"])`)

    before(() => {
      cy.fetchAllItems(apiPath).then((all) => {
        // Ungrouped rows only: a group's card carries every shop's photos, not
        // this row's alone (connector_groups.cy.ts covers those).
        const withFiles = (all as Record<string, unknown>[]).filter(i => !i.product_group).map(item => ({
          item,
          files: imageFilesFor(slug, item),
        }))
        multi = withFiles.find(x => x.files.length > 1)
        single = withFiles.find(x => x.files.length === 1)
      })
    })

    beforeEach(() => {
      cy.visit(`/${slug}`)
    })

    it('renders one dot per image for a multi-image product', () => {
      if (!multi) return
      cardFor(multi.item.id)
        .find('[data-cy="card-image-dot"]')
        .should('have.length', multi.files.length)
    })

    it('reports the full image count on the image area', () => {
      if (!multi) return
      cardFor(multi.item.id)
        .find('[data-cy="gear-card-image-area"]')
        .should('have.attr', 'data-image-count', String(multi.files.length))
    })

    it('shows prev/next controls for a multi-image product', () => {
      if (!multi) return
      cardFor(multi.item.id).within(() => {
        cy.get('[data-cy="card-image-prev"]').should('exist')
        cy.get('[data-cy="card-image-next"]').should('exist')
      })
    })

    it('starts on the primary (first) image', () => {
      if (!multi) return
      cardFor(multi.item.id)
        .find('[data-cy="gear-card-img"]')
        .should('have.attr', 'src')
        .and('include', multi.files[0])
    })

    it('next advances to the second image and moves the active dot', () => {
      if (!multi) return
      cardFor(multi.item.id).within(() => {
        cy.get('[data-cy="card-image-next"]').click()
        cy.get('[data-cy="gear-card-img"]').should('have.attr', 'src').and('include', multi!.files[1])
        cy.get('[data-cy="card-image-dot"]').eq(1).should('have.attr', 'data-active', 'true')
        cy.get('[data-cy="card-image-dot"]').eq(0).should('have.attr', 'data-active', 'false')
      })
    })

    it('cycles through every image and wraps back to the first', () => {
      if (!multi) return
      cardFor(multi.item.id).within(() => {
        // Step through each image in turn, asserting the manifest order.
        multi!.files.slice(1).forEach((file) => {
          cy.get('[data-cy="card-image-next"]').click()
          cy.get('[data-cy="gear-card-img"]').should('have.attr', 'src').and('include', file)
        })
        // One more click wraps to the primary image.
        cy.get('[data-cy="card-image-next"]').click()
        cy.get('[data-cy="gear-card-img"]').should('have.attr', 'src').and('include', multi!.files[0])
      })
    })

    it('prev from the first image wraps to the last', () => {
      if (!multi) return
      cardFor(multi.item.id).within(() => {
        cy.get('[data-cy="card-image-prev"]').click()
        cy.get('[data-cy="gear-card-img"]')
          .should('have.attr', 'src')
          .and('include', multi!.files[multi!.files.length - 1])
      })
    })

    it('clicking a dot jumps straight to that image', () => {
      if (!multi) return
      const last = multi.files.length - 1
      cardFor(multi.item.id).within(() => {
        cy.get('[data-cy="card-image-dot"]').eq(last).click()
        cy.get('[data-cy="gear-card-img"]').should('have.attr', 'src').and('include', multi!.files[last])
        cy.get('[data-cy="card-image-dot"]').eq(last).should('have.attr', 'data-active', 'true')
      })
    })

    it('carousel controls do not navigate to the detail page', () => {
      if (!multi) return
      cardFor(multi.item.id).find('[data-cy="card-image-next"]').click()
      cy.url().should('not.include', `/${slug}/${multi.item.id}`)
    })

    it('single-image products show no dots and no controls', () => {
      if (!single) return
      cardFor(single.item.id).within(() => {
        cy.get('[data-cy="gear-card-img"]').should('be.visible')
        cy.get('[data-cy="card-image-dot"]').should('not.exist')
        cy.get('[data-cy="card-image-next"]').should('not.exist')
        cy.get('[data-cy="card-image-prev"]').should('not.exist')
      })
    })
  })
})

// ── Card image fit ────────────────────────────────────────────────────────────
// docs/DESIGN.md § Gear Card Anatomy → Image area. Nothing is ever cropped: the photo
// is fitted inside the band, and since every shot in the library is narrower
// (0.67–1.54 w/h) than the ~1.9 band, that always lands as a fit by HEIGHT with
// bars left and right. The bars are filled by a blurred copy of the same file,
// so they carry the photo's own background colour instead of a grey gutter.
//
// Measured, not read off the class list: the <img> box always fills the band, so
// the size that matters is the PAINTED rectangle inside it. `painted()` applies
// the object-fit: contain math to the real band and the real file — the numbers
// only come out right if the fit really is contain (asserted alongside) and the
// band really is wider than the shot, which is the invariant worth holding.

// The rectangle an object-fit: contain image actually paints inside its box.
function painted(box: DOMRect, nat: { w: number; h: number }) {
  const scale = Math.min(box.width / nat.w, box.height / nat.h)
  const w = nat.w * scale
  const h = nat.h * scale
  return { w, h, left: box.left + (box.width - w) / 2, top: box.top + (box.height - h) / 2 }
}

GEAR_TYPES.forEach(({ slug, apiPath, label }) => {
  describe(`Card image fit — ${label}`, () => {
    let withImages: { item: Record<string, unknown>; files: string[] } | undefined
    let multi: { item: Record<string, unknown>; files: string[] } | undefined
    let none: Record<string, unknown> | undefined

    const cardFor = (id: unknown) =>
      cy.get(`[data-cy="gear-card"]:has([data-cy="gear-card-name"][href="/${slug}/${id}"])`)

    // Band rect, image box, the file's intrinsic size and the object-fit mode.
    // Scrolls the card into view and waits for the file to decode first: images
    // are lazy, and an undecoded one has no intrinsic size to fit.
    const measure = (
      id: unknown,
      fn: (r: {
        area: DOMRect
        box: DOMRect
        nat: { w: number; h: number }
        fit: string
      }) => void,
    ) => {
      cardFor(id).scrollIntoView()
      cardFor(id)
        .find('[data-cy="gear-card-img"]')
        .should(($img) => {
          expect(($img[0] as HTMLImageElement).naturalWidth, 'image has decoded').to.be.greaterThan(0)
        })
      cardFor(id).then(($card) => {
        const $img = $card.find('[data-cy="gear-card-img"]')
        const img = $img[0] as HTMLImageElement
        fn({
          area: $card.find('[data-cy="gear-card-image-area"]')[0].getBoundingClientRect(),
          box: img.getBoundingClientRect(),
          nat: { w: img.naturalWidth, h: img.naturalHeight },
          fit: $img.css('object-fit'),
        })
      })
    }

    before(() => {
      cy.fetchAllItems(apiPath).then((all) => {
        // Ungrouped rows only: a group's card carries every shop's photos, not
        // this row's alone (connector_groups.cy.ts covers those).
        const withFiles = (all as Record<string, unknown>[]).filter(i => !i.product_group).map(item => ({
          item,
          files: imageFilesFor(slug, item),
        }))
        withImages = withFiles.find(x => x.files.length > 0)
        multi = withFiles.find(x => x.files.length > 1)
        none = withFiles.find(x => x.files.length === 0)?.item
      })
    })

    beforeEach(() => {
      cy.visit(`/${slug}`)
    })

    it('fits the whole photo inside the band, cropping nothing', () => {
      if (!withImages) return
      measure(withImages.item.id, ({ area, box, fit }) => {
        expect(fit, 'fitted, not cropped — cover would slice off the overflow').to.equal('contain')
        // The box fills the band; object-fit does the letterboxing inside it.
        expect(box.width, 'box spans the band').to.be.closeTo(area.width, 1)
        expect(box.height, 'box spans the band').to.be.closeTo(area.height, 1)
      })
    })

    it('scales the image to the full height of the band', () => {
      if (!withImages) return
      measure(withImages.item.id, ({ area, box, nat }) => {
        const p = painted(box, nat)
        expect(p.h, 'image height fills the band').to.be.closeTo(area.height, 1)
        expect(p.top, 'nothing cropped off the top').to.be.gte(area.top - 1)
        expect(p.top + p.h, 'nothing cropped off the bottom').to.be.lte(area.bottom + 1)
      })
    })

    it('pillarboxes it, centred, instead of filling the band edge to edge', () => {
      if (!withImages) return
      measure(withImages.item.id, ({ area, box, nat }) => {
        const p = painted(box, nat)
        // Holds for every file we hold today. A shot wider than the band would
        // fit by width instead and letterbox top/bottom — the backdrop covers
        // either case, but the vertical fit is what the card band is tuned for.
        expect(nat.w / nat.h, 'shot is narrower than the band').to.be.lessThan(
          area.width / area.height,
        )
        expect(p.w, 'image is narrower than the band').to.be.lessThan(area.width)
        expect(p.left, 'bar on the left').to.be.gt(area.left)
        expect(p.left + p.w, 'bar on the right').to.be.lt(area.right)
        expect(p.left - area.left, 'bars are even — image is centred').to.be.closeTo(
          area.right - (p.left + p.w),
          2,
        )
      })
    })

    it('fills the bars with a blurred copy of the image, behind it', () => {
      if (!withImages) return
      cardFor(withImages.item.id).scrollIntoView()
      // The photos arrive with the media manifest, after the cards render.
      cardFor(withImages.item.id).find('[data-cy="card-image-backdrop"]').should('exist')
      cardFor(withImages.item.id).then(($card) => {
        const $backdrop = $card.find('[data-cy="card-image-backdrop"]')
        expect($backdrop, 'backdrop exists').to.have.length(1)
        expect($backdrop.attr('src'), 'shows the current image').to.include(withImages!.files[0])
        expect($backdrop.css('filter'), 'blurred, not a second sharp picture').to.match(/blur\(/)
        expect($backdrop.attr('aria-hidden'), 'decorative').to.equal('true')
        // Lazy like the image it backs — a CSS background would fetch for every
        // off-screen card in the grid.
        expect($backdrop.attr('loading'), 'lazily loaded').to.equal('lazy')

        const area = $card.find('[data-cy="gear-card-image-area"]')[0].getBoundingClientRect()
        const bd = $backdrop[0].getBoundingClientRect()
        expect(bd.width, 'spans the band').to.be.gte(area.width - 1)
        expect(bd.height, 'spans the band').to.be.gte(area.height - 1)

        // Painted under the sharp image: the image comes later in the DOM *and*
        // is positioned, so it joins the same paint layer as the absolute
        // backdrop and wins on order. A static image would be painted under it.
        const $img = $card.find('[data-cy="gear-card-img"]')
        const FOLLOWING = 4 // Node.DOCUMENT_POSITION_FOLLOWING
        expect($backdrop[0].compareDocumentPosition($img[0]) & FOLLOWING, 'image comes after')
          .to.be.greaterThan(0)
        expect($img.css('position'), 'image is in the positioned layer').to.not.equal('static')
      })
    })

    it('clips the band, so the over-scaled backdrop cannot spill onto the content', () => {
      if (!withImages) return
      // The backdrop is deliberately scaled past the band's edges (it pushes the
      // blur's own soft border out of frame), so its *rect* is larger than the
      // band by design — what has to hold is that the band paints nothing
      // outside itself. That is the clip, not the geometry.
      cardFor(withImages.item.id).scrollIntoView()
      cardFor(withImages.item.id)
        .find('[data-cy="gear-card-image-area"]')
        .should(($area) => {
          expect($area.css('overflow'), 'band clips its own backdrop').to.equal('hidden')
        })
    })

    it('swaps the backdrop with the carousel', () => {
      if (!multi) return
      cardFor(multi.item.id).find('[data-cy="card-image-next"]').click()
      cardFor(multi.item.id)
        .find('[data-cy="card-image-backdrop"]')
        .should('have.attr', 'src')
        .and('include', multi.files[1])
    })

    it('renders no backdrop for a product with no image', () => {
      if (!none) return
      cardFor(none.id).within(() => {
        cy.get('[data-cy="card-image-backdrop"]').should('not.exist')
        cy.contains('No image').should('be.visible')
      })
    })
  })
})

// ── Whole-card link ───────────────────────────────────────────────────────────
// docs/DESIGN.md § Gear Card Anatomy → "The whole card is the link": everything on a
// card that is not one of its own controls navigates to the detail page. Only
// the product name used to, which is a ~150px target inside a ~300x340px object
// that already reads as pressable.
//
// It is a stretched overlay anchor, so the coverage assertion is geometric: the
// overlay's rect must equal the card's. Cypress cannot usefully click *through*
// it (clicking the image band would fail its own actionability check — the
// overlay is a sibling, not a descendant, so Cypress reports it as a covering
// element), and that same fact is what the control tests exploit: if the overlay
// sat above Compare or the carousel arrows, clicking those would fail exactly
// that way rather than silently doing nothing.
//
// Two types, not all eight: the card component is shared, so the second one only
// guards the per-type config (different specs, different price row).
;[
  { slug: 'webbings', label: 'Webbings' },
  { slug: 'weblocks', label: 'Weblocks' },
].forEach(({ slug, label }) => {
  describe(`Whole-card link — ${label}`, () => {
    beforeEach(() => {
      cy.visit(`/${slug}`)
      cy.get('[data-cy="gear-card"]').should('have.length.greaterThan', 0)
    })

    it('covers the entire card with a link to the detail page', () => {
      cy.get('[data-cy="gear-card"]').first().then(($card) => {
        const card = $card[0].getBoundingClientRect()
        cy.wrap($card).find('[data-cy="gear-card-link"]').then(($link) => {
          const link = $link[0].getBoundingClientRect()
          // A stretched overlay, not a strip. The tolerance is the card's own
          // 1px border on each side: `inset-0` spans the padding box, so the
          // overlay is 2px shy of the card's border-box in each dimension.
          expect(link.top, 'top').to.be.closeTo(card.top, 2)
          expect(link.left, 'left').to.be.closeTo(card.left, 2)
          expect(link.width, 'width').to.be.closeTo(card.width, 2.5)
          expect(link.height, 'height').to.be.closeTo(card.height, 2.5)
        })
      })
    })

    it('points the overlay at the same detail page as the product name', () => {
      cy.get('[data-cy="gear-card"]').each(($card) => {
        const name = $card.find('[data-cy="gear-card-name"]').attr('href')
        expect($card.find('[data-cy="gear-card-link"]').attr('href')).to.eq(name)
        expect(name).to.match(new RegExp(`^/${slug}/\\d+$`))
      })
    })

    it('navigates to the detail page when the card is clicked', () => {
      cy.get('[data-cy="gear-card"]').first().then(($card) => {
        const href = $card.find('[data-cy="gear-card-name"]').attr('href')
        // 'left' — over the image band's dead space, nowhere near the name.
        cy.wrap($card).find('[data-cy="gear-card-link"]').click('left')
        cy.location('pathname').should('eq', href)
      })
    })

    // ── The controls the card owns still win ────────────────────────────────
    // Each of these fails with Cypress's "covered by another element" if the
    // overlay is ever stacked above the control.

    it('does not navigate when Compare is clicked', () => {
      cy.get('[data-cy="gear-card"]').first().find('[data-cy="btn-compare"]').click()
      cy.location('pathname').should('eq', `/${slug}`)
      cy.get('[data-cy="compare-bar"]').should('exist')
    })

    it('does not navigate when the carousel arrows or dots are clicked', () => {
      cy.get('[data-cy="gear-card"]:has([data-cy="card-image-next"])').first().within(() => {
        cy.get('[data-cy="card-image-next"]').click()
        cy.get('[data-cy="card-image-dot"]').last().click()
      })
      cy.location('pathname').should('eq', `/${slug}`)
    })

    it('keeps View product pointing off-site, and clickable', () => {
      cy.get('[data-cy="gear-card"]:has([data-cy="btn-product"])').first()
        .find('[data-cy="btn-product"]')
        .should('have.attr', 'target', '_blank')
        .and('have.attr', 'href')
        .and('match', /^https?:\/\//)
      // Not clicked: it leaves for a third-party site. That it is reachable at
      // all is covered by the overlay's stacking order, asserted above.
    })

    it('still reaches the detail page by the product name', () => {
      cy.get('[data-cy="gear-card"]').first().find('[data-cy="gear-card-name"]').click()
      cy.url().should('match', new RegExp(`/${slug}/\\d+`))
    })

    // ── Accessibility: one card, one stop in the tab order ──────────────────

    it('exposes the overlay to the mouse only — the name stays the a11y route', () => {
      cy.get('[data-cy="gear-card"]').first().within(() => {
        cy.get('[data-cy="gear-card-link"]')
          .should('have.attr', 'aria-hidden', 'true')
          .and('have.attr', 'tabindex', '-1')
        cy.get('[data-cy="gear-card-name"]').should('not.have.attr', 'aria-hidden')
        cy.get('[data-cy="gear-card-name"]').should('not.have.attr', 'tabindex')
      })
    })
  })
})

// ── "Not ISA Certified" pill ─────────────────────────────────────────────────
// Two certification labels only, both from the ISA's approved-gear list: the
// ISA stamp, or the solid red "Not ISA Certified" pill. On the five certifiable
// types (support/gear_types.ts — webbing, weblock, leash ring, grip, roller)
// every card carries exactly one of the two. Kits and tree protectors cannot be
// ISA certified and carry neither. The old outlined "Uncertified" pill and the
// strength-computed gray "Not for Highline" pill are gone.

const CERTIFIABLE_TYPES = GEAR_TYPES.filter(t => t.certifiable)
const PLAIN_TYPES = GEAR_TYPES.filter(t => !t.certifiable)

CERTIFIABLE_TYPES.forEach(({ slug, apiPath, label }) => {
  describe(`Not ISA Certified pill — ${label}`, () => {
    const cardFor = (id: unknown) =>
      cy.get(`[data-cy="gear-card"]:has([data-cy="gear-card-name"][href="/${slug}/${id}"])`)

    it('labels an item the ISA has not approved "Not ISA Certified", in solid red', () => {
      cy.fetchAllItems(apiPath).then((all) => {
        const item = (all as Record<string, unknown>[]).find(i => i.isa_certified !== true)
        if (!item) return
        cy.visit(`/${slug}`)
        cardFor(item.id)
          .find('[data-cy="isa-not-certified-pill"]')
          .should('be.visible')
          .and('have.text', 'Not ISA Certified')
          .and('have.css', 'color', 'rgb(255, 255, 255)')
      })
    })

    // Red-600, the ISA Recall red — and NOT the Historic badge's orange: a
    // retired, uncertified card carries both, and certification is the safety
    // statement of the two. Tailwind v4 serialises red-600 as oklch.
    it('is red, not the Historic badge\'s orange', () => {
      cy.fetchAllItems(apiPath).then((all) => {
        const items = all as Record<string, unknown>[]
        const item = items.find(i => i.isa_certified !== true && i.active === false)
        if (!item) return
        cy.visit(`/${slug}`)
        cardFor(item.id).within(() => {
          cy.get('[data-cy="isa-not-certified-pill"]')
            .should('have.css', 'background-color', RED_600)
          cy.get('[data-cy="historic-badge"]')
            .should('not.have.css', 'background-color', RED_600)
        })
      })
    })

    it('never labels a certified item "Not ISA Certified"', () => {
      cy.fetchAllItems(apiPath).then((all) => {
        const certified = (all as Record<string, unknown>[]).find(i => i.isa_certified === true)
        if (!certified) return
        cy.visit(`/${slug}`)
        cardFor(certified.id).within(() => {
          cy.get('[data-cy="isa-approved-badge"]').should('exist')
          cy.get('[data-cy="isa-not-certified-pill"]').should('not.exist')
        })
      })
    })

    it('gives every card exactly one certification statement', () => {
      cy.visit(`/${slug}`)
      cy.get('[data-cy="gear-card"]').should('exist')
      cy.get('[data-cy="gear-card"]').each(($card) => {
        const stamp = $card.find('[data-cy="isa-approved-badge"]').length
        const notCertified = $card.find('[data-cy="isa-not-certified-pill"]').length
        expect(stamp + notCertified, 'one of stamp / Not ISA Certified').to.equal(1)
      })
      // …and none of the retired labels.
      cy.get('[data-cy="uncertified-pill"]').should('not.exist')
      cy.get('[data-cy="classification-pill"]').should('not.exist')
    })

    it('stacks the pill above the ISA warning bubble', () => {
      cy.fetchAllItems(apiPath).then((all) => {
        const warned = (all as Record<string, unknown>[]).find(
          i => i.isa_warning != null && i.isa_warning !== 'No Warning' && i.isa_certified !== true,
        )
        if (!warned) return
        cy.visit(`/${slug}`)
        cardFor(warned.id).within(() => {
          cy.get('[data-cy="isa-warning-badge"]').then(($badge) => {
            cy.get('[data-cy="isa-not-certified-pill"]').then(($pill) => {
              expect($pill[0].getBoundingClientRect().bottom)
                .to.be.lte($badge[0].getBoundingClientRect().top + 1)
            })
          })
        })
      })
    })
  })
})

PLAIN_TYPES.forEach(({ slug, label }) => {
  describe(`Not ISA Certified pill — ${label} (none expected)`, () => {
    it('carries no certification label at all', () => {
      cy.visit(`/${slug}`)
      cy.get('[data-cy="gear-card"]').should('exist')
      cy.get('[data-cy="isa-not-certified-pill"]').should('not.exist')
      cy.get('[data-cy="isa-approved-badge"]').should('not.exist')
    })
  })
})
