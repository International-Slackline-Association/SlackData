// Mobile / responsive contract, run at 390×844 (iPhone 14). Everything else in
// the suite runs at the config default of 1440×900, so this is the only place
// the narrow layout is exercised.
//
// The single most valuable assertion here is the horizontal-overflow check: it
// catches the whole class of bug this suite was written for (a fixed-width
// column, an unwrapped table, a min-w popover) on every route at once, without
// caring how the layout is implemented.

import { GEAR_TYPES } from '../support/gear_types'

const PHONE: [number, number] = [390, 844]

// iOS/Android tap-target guidance is 44px. Filter pills sit in dense wrapping
// groups where 44px would push the longer lists off-screen, so they get 36px —
// still a comfortable target given their generous width.
const TAP_MIN = 44
const PILL_MIN = 36

function expectNoHorizontalOverflow() {
  cy.document().then((doc) => {
    const el = doc.documentElement
    // +1 absorbs sub-pixel rounding on fractional device widths.
    expect(
      el.scrollWidth,
      `page scrolls horizontally (${el.scrollWidth}px of content in ${el.clientWidth}px)`,
    ).to.be.at.most(el.clientWidth + 1)
  })
}

describe('Mobile — no horizontal overflow', () => {
  beforeEach(() => cy.viewport(...PHONE))

  GEAR_TYPES.forEach(({ slug, apiPath, label }) => {
    it(`${label} listing fits the viewport`, () => {
      cy.visit(`/${slug}`)
      cy.get('[data-cy="gear-card"]').should('have.length.greaterThan', 0)
      expectNoHorizontalOverflow()
    })

    it(`${label} detail page fits the viewport`, () => {
      cy.fetchAllItems(apiPath).then((all) => {
        cy.visit(`/${slug}/${all[0].id}`)
        cy.get('[data-cy="gear-detail"]').should('be.visible')
        expectNoHorizontalOverflow()
      })
    })
  })

  it('manufacturers fits the viewport', () => {
    cy.visit('/manufacturers')
    cy.get('[data-cy="manufacturers-card"]').should('have.length.greaterThan', 0)
    expectNoHorizontalOverflow()
  })

  it('a brand page fits the viewport', () => {
    cy.visit('/manufacturers')
    cy.get('[data-cy="manufacturers-card"]').first().click()
    cy.location('pathname').should('match', /^\/manufacturers\/\d+$/)
    expectNoHorizontalOverflow()
  })

  it('the safety page fits the viewport', () => {
    cy.visit('/safety')
    expectNoHorizontalOverflow()
  })

  it('the compare table scrolls inside itself, not the page', () => {
    cy.visit('/webbings')
    cy.get('[data-cy="btn-compare"]').eq(0).click()
    cy.get('[data-cy="btn-compare"]').eq(1).click()
    cy.get('[data-cy="compare-bar-view-btn"]').click()
    cy.get('[data-cy="compare-table"]').should('be.visible')
    // The table itself is allowed — required, even — to be wider than the phone.
    // The page around it must not be.
    expectNoHorizontalOverflow()
  })
})

describe('Mobile — single-column layout', () => {
  beforeEach(() => {
    cy.viewport(...PHONE)
    cy.visit('/webbings')
  })

  it('stacks the card grid into one column', () => {
    cy.get('[data-cy="gear-card"]').should('have.length.greaterThan', 1)
    cy.get('[data-cy="gear-card"]').then(($cards) => {
      const top0 = $cards[0].getBoundingClientRect().top
      const top1 = $cards[1].getBoundingClientRect().top
      expect(top1, 'second card sits below the first, not beside it').to.be.greaterThan(top0)
    })
  })

  it('does not render the desktop filter sidebar', () => {
    cy.get('[data-cy="gear-grid"]').should('exist')
    cy.get('[data-cy="filter-sidebar"]').should('not.exist')
  })

  it('gives the results the full width of the page', () => {
    cy.get('[data-cy="gear-card"]').first().then(($card) => {
      // The old bug: a 280px sidebar in an uncollapsed flex row squeezed the
      // grid to a few dozen pixels. Anything under half the viewport means the
      // sidebar (or something like it) is stealing the row again.
      expect($card[0].getBoundingClientRect().width).to.be.greaterThan(390 / 2)
    })
  })
})

describe('Mobile — filters live in a bottom sheet', () => {
  beforeEach(() => {
    cy.viewport(...PHONE)
    cy.visit('/webbings')
  })

  it('shows a filter bar with a Filters button instead of the sidebar', () => {
    cy.get('[data-cy="mobile-filter-bar"]').should('be.visible')
    cy.get('[data-cy="mobile-filter-btn"]').should('be.visible').and('have.attr', 'data-count', '0')
    cy.get('[data-cy="sheet"]').should('not.exist')
  })

  it('opens the sidebar in a sheet and closes it again', () => {
    cy.get('[data-cy="mobile-filter-btn"]').click()
    cy.get('[data-cy="sheet"]').should('be.visible')
    // In the sheet, not `be.visible`: once every filter group has rendered the
    // sidebar is far taller than the sheet's scroll region, and Cypress judges
    // an element under a fixed ancestor by its centre point, which is then
    // below the screen. That passed or failed by when the check ran.
    cy.get('[data-cy="sheet"] [data-cy="filter-sidebar"]').should('exist')
    // docs/DESIGN.md: the scope control is always visible, in either layout.
    cy.get('[data-cy="status-toggle"]').should('be.visible')

    cy.get('[data-cy="sheet-close"]').click()
    cy.get('[data-cy="sheet"]').should('not.exist')
    cy.get('[data-cy="filter-sidebar"]').should('not.exist')
  })

  it('applies a filter from the sheet and badges the button with the count', () => {
    cy.get('[data-cy="mobile-filter-btn"]').click()
    cy.get('[data-cy="filter-pill"]').first().click()
    // The filter went to the URL like any other.
    cy.location('search').should('not.equal', '')
    // And the footer count reflects the narrowed list while the sheet is open.
    cy.get('[data-cy="sheet-apply"]').should('contain.text', 'result')

    cy.get('[data-cy="sheet-apply"]').click()
    cy.get('[data-cy="sheet"]').should('not.exist')
    cy.get('[data-cy="mobile-filter-btn"]').should('have.attr', 'data-count', '1')
  })

  it('opens sort in a sheet and applies a choice', () => {
    cy.get('[data-cy="mobile-sort-btn"]').click()
    cy.get('[data-cy="sheet"]').should('be.visible')
    cy.get('[data-cy="sort-option"][data-field="name"][data-direction="desc"]').click()
    cy.get('[data-cy="sheet"]').should('not.exist')
    cy.location('search').should('contain', 'sort=name-desc')
    cy.get('[data-cy="mobile-sort-btn"]').should('contain.text', 'Z→A')
  })

  it('keeps the filter bar reachable after scrolling down the results', () => {
    cy.scrollTo(0, 1200)
    cy.get('[data-cy="mobile-filter-btn"]').should('be.visible')
  })
})

describe('Mobile — navigation strip', () => {
  beforeEach(() => {
    cy.viewport(...PHONE)
    cy.visit('/webbings')
  })

  it('keeps every gear tab on a single row', () => {
    cy.get('[data-cy="nav-tab"]').then(($tabs) => {
      const tops = [...$tabs].map((t) => Math.round(t.getBoundingClientRect().top))
      expect(new Set(tops).size, 'all tabs share one row').to.equal(1)
    })
  })

  it('keeps the header short enough to leave room for results', () => {
    cy.get('[data-cy="top-nav"]').then(($nav) => {
      // Wrapping 10 tabs used to cost 200px+ of permanently sticky chrome.
      expect($nav[0].getBoundingClientRect().height).to.be.lessThan(140)
    })
  })

  // The ISA credit used to paint over the Manufacturers link at phone width.
  it('keeps the ISA credit clear of the Manufacturers link', () => {
    cy.get('[data-cy="isa-supported-by"]').then(($credit) => {
      cy.get('[data-cy="manufacturers-link"]').then(($mfr) => {
        const c = $credit[0].getBoundingClientRect()
        const m = $mfr[0].getBoundingClientRect()
        const overlaps = c.left < m.right && m.left < c.right && c.top < m.bottom && m.top < c.bottom
        expect(overlaps, 'credit overlaps Manufacturers').to.equal(false)
        expect(c.right, 'credit on screen').to.be.at.most(390)
      })
    })
  })

  it('scrolls the active tab into view on a later category', () => {
    cy.get('[data-cy="nav-tab"][data-type="tricklinekits"]').click({ force: true })
    cy.get('[data-cy="nav-tab"][data-active="true"]').then(($tab) => {
      const r = $tab[0].getBoundingClientRect()
      expect(r.left).to.be.at.least(0)
      expect(r.right).to.be.at.most(390)
    })
  })
})

describe('Mobile — touch targets', () => {
  beforeEach(() => {
    cy.viewport(...PHONE)
    cy.visit('/webbings')
  })

  const atLeast = (selector: string, min: number) => {
    cy.get(selector).each(($el) => {
      expect(
        $el[0].getBoundingClientRect().height,
        `${selector} is too small to tap`,
      ).to.be.at.least(min)
    })
  }

  it('gives nav tabs a full-size tap target', () => atLeast('[data-cy="nav-tab"]', TAP_MIN))

  it('gives the filter and sort buttons a full-size tap target', () => {
    atLeast('[data-cy="mobile-filter-btn"]', TAP_MIN)
    atLeast('[data-cy="mobile-sort-btn"]', TAP_MIN)
  })

  it('gives the card action buttons a usable tap target', () => {
    atLeast('[data-cy="btn-compare"]', 40)
  })

  it('gives filter pills a usable tap target', () => {
    cy.get('[data-cy="mobile-filter-btn"]').click()
    atLeast('[data-cy="filter-pill"]', PILL_MIN)
  })

  it('gives the carousel arrows a usable tap target', () => {
    cy.get('[data-cy="card-image-next"]').then(($arrows) => {
      if (!$arrows.length) return // not every type has multi-image items
      atLeast('[data-cy="card-image-next"]', 32)
    })
  })
})

describe('Mobile — compare bar does not cover content', () => {
  beforeEach(() => {
    cy.viewport(...PHONE)
    cy.visit('/webbings')
  })

  it('leaves the footer reachable below the bar', () => {
    cy.get('[data-cy="btn-compare"]').first().click()
    cy.get('[data-cy="compare-bar"]').should('be.visible')
    cy.scrollTo('bottom')
    cy.get('[data-cy="site-footer"]').then(($footer) => {
      cy.get('[data-cy="compare-bar"]').then(($bar) => {
        expect(
          $footer[0].getBoundingClientRect().bottom,
          'footer is not hidden underneath the fixed compare bar',
        ).to.be.at.most($bar[0].getBoundingClientRect().top + 1)
      })
    })
  })

  it('keeps the count and the CTA on screen with four items selected', () => {
    for (let i = 0; i < 4; i += 1) cy.get('[data-cy="btn-compare"]').eq(i).click()
    cy.get('[data-cy="compare-bar-item"]').should('have.length', 4)
    cy.get('[data-cy="compare-bar-count"]').should('be.visible')
    cy.get('[data-cy="compare-bar-view-btn"]').should('be.visible').and('not.be.disabled')
  })
})

describe('Mobile — detail page', () => {
  beforeEach(() => cy.viewport(...PHONE))

  it('stacks the image above the specs instead of beside them', () => {
    cy.fetchAllItems('webbing').then((all) => {
      cy.visit(`/webbings/${all[0].id}`)
      cy.get('[data-cy="detail-img"]').then(($img) => {
        cy.get('[data-cy="spec-table"]').then(($specs) => {
          expect(
            $specs[0].getBoundingClientRect().top,
            'specs sit below the image, not in a second column',
          ).to.be.greaterThan($img[0].getBoundingClientRect().top)
        })
      })
    })
  })
})

// The sticky filter bar is chrome: nothing scrolling past it may paint over it.
//
// It did, and not because of a measurement or a browser quirk. GearCard's root
// was `relative` with no z-index, so it opened no stacking context and its
// `relative z-10` title link and action buttons landed in the ROOT one — tying
// with this bar's own z-10 and winning on DOM order, since the cards come after
// it. Card titles and Save/Compare buttons therefore drew straight over the
// pinned search box. The fix is `isolate` on the card, not a bigger z on the bar.
//
// Asserted with elementFromPoint rather than by comparing rectangles: overlap is
// exactly the question "what is painted here?", and rectangles cannot answer it.
describe('Mobile — nothing paints over the sticky filter bar', () => {
  beforeEach(() => cy.viewport(...PHONE))

  it('owns every point inside itself while cards scroll past', () => {
    cy.visit('/webbings')
    cy.get('[data-cy="gear-card"]').should('have.length.greaterThan', 3)

    // Sweep offsets: the intruders are narrow bands (a title line, a button
    // row), so a single scroll position can easily miss them.
    for (let y = 300; y <= 2200; y += 100) {
      cy.scrollTo(0, y)
      cy.window().then((w) => {
        const bar = w.document.querySelector('[data-cy="mobile-filter-bar"]') as HTMLElement
        const r = bar.getBoundingClientRect()
        const intruders: string[] = []
        for (let fx = 0.1; fx < 1; fx += 0.2) {
          for (let dy = 3; dy < r.height; dy += 8) {
            const el = w.document.elementFromPoint(r.left + r.width * fx, r.top + dy)
            if (el && !bar.contains(el)) {
              intruders.push(`${el.tagName}.${(el as HTMLElement).className.slice(0, 40)}`)
            }
          }
        }
        expect(intruders, `scrolled to ${y}px: elements painting over the sticky bar`).to.deep.equal(
          [],
        )
      })
    }
  })
})
