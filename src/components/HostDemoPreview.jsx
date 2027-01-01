import React, {useEffect, useRef, useState} from 'react';
import {HOST_DEMO_LISTINGS, HOST_DEMO_RATE_LABELS} from '../lib/hostDemoListings.js';

const cad = value => new Intl.NumberFormat('en-CA', {style: 'currency', currency: 'CAD', maximumFractionDigits: 0}).format(value);

function DemoListingImage({src, alt, className = '', loading}) {
  if (src !== '/driveway-template.png') return <img className={className} src={src} alt={alt} loading={loading} />;

  return <div className={`${className} ps-host-demo-driveway`} role="img"
    aria-label={`${alt}. Illustrative four-space layout: Spots A and B are private; Spots C and D are for rent.`}>
    <div className="ps-host-demo-driveway-scene">
      <img src={src} alt="" loading={loading} />
      <div className="ps-host-demo-driveway-grid" aria-hidden="true">
        {['A', 'B', 'C', 'D'].map(letter => {
          const isForRent = letter === 'C' || letter === 'D';
          return <div key={letter} className={`ps-host-demo-driveway-spot${isForRent ? ' is-for-rent' : ''}`}>
            <strong>Spot {letter}</strong>
            <span className="ps-host-demo-driveway-symbol">{isForRent ? '🚗' : '×'}</span>
            <span className="ps-host-demo-driveway-status">{isForRent ? 'FOR RENT' : 'PRIVATE'}</span>
          </div>;
        })}
      </div>
    </div>
  </div>;
}

function ExampleRates({listing}) {
  return <div className="ps-host-demo-prices">
    <p>Illustrative Host prices · CAD</p>
    <dl>
      {HOST_DEMO_RATE_LABELS.map(({unit, label, suffix}) => <div key={unit}>
        <dt>{label}</dt>
        <dd>{cad(listing.pricingTariff.rates[unit] / 100)}<span>/{suffix}</span></dd>
      </div>)}
    </dl>
  </div>;
}

// A separate read-only presentation: no legacy ListingDetail, reservation,
// authentication, directions or payment components are mounted by this view.
export default function HostDemoPreview({MapComponent, onClose, onHostClick}) {
  const [selectedId, setSelectedId] = useState(null);
  const [openedId, setOpenedId] = useState(null);
  const [viewportHeight, setViewportHeight] = useState(null);
  const previewContainer = useRef(null);
  const detailHeading = useRef(null);
  const overviewHeading = useRef(null);
  const mapContainer = useRef(null);
  const exampleButtons = useRef(new Map());
  const returnFocusId = useRef(null);
  const selected = HOST_DEMO_LISTINGS.find(listing => listing.id === selectedId) || null;
  const opened = HOST_DEMO_LISTINGS.find(listing => listing.id === openedId) || null;

  useEffect(() => {
    const container = previewContainer.current;
    if (!container) return;
    const header = document.querySelector('.ps-header');
    const visualViewport = window.visualViewport;
    const measure = () => {
      const visibleTop = Number.isFinite(visualViewport?.offsetTop) ? visualViewport.offsetTop : 0;
      const visibleHeight = Number.isFinite(visualViewport?.height) ? visualViewport.height : window.innerHeight;
      const headerBottom = header?.getBoundingClientRect().bottom || 0;
      const sectionTop = container.getBoundingClientRect().top;
      const available = Math.max(1, Math.floor(visibleTop + visibleHeight - Math.max(visibleTop, headerBottom, sectionTop)));
      setViewportHeight(current => current === available ? current : available);
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, {passive: true});
    visualViewport?.addEventListener?.('resize', measure);
    visualViewport?.addEventListener?.('scroll', measure);
    // Header wrapping and font loading can change its height independently of
    // window resize. Observe the header only, never this measured container.
    const observer = header && window.ResizeObserver ? new window.ResizeObserver(measure) : null;
    if (observer) observer.observe(header);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure);
      visualViewport?.removeEventListener?.('resize', measure);
      visualViewport?.removeEventListener?.('scroll', measure);
    };
  }, []);

  useEffect(() => {
    if (opened) detailHeading.current?.focus();
    else (exampleButtons.current.get(returnFocusId.current) || overviewHeading.current)?.focus();
  }, [openedId]);

  function viewExample(listing) {
    if (!HOST_DEMO_LISTINGS.some(example => example.id === listing?.id)) return;
    returnFocusId.current = listing.id;
    setSelectedId(listing.id);
    setOpenedId(listing.id);
  }

  return <section ref={previewContainer} className="ps-host-demo" aria-label="Sample driveway preview"
    data-compact={viewportHeight !== null && viewportHeight < 420 ? 'true' : undefined}
    style={viewportHeight === null ? undefined : {'--ps-host-demo-viewport-height': `${viewportHeight}px`}}>
    <div className="ps-host-demo-banner">
      <img src="/icons/icon-192x192.png" width="40" height="40" alt="" />
      <div>
        <strong>Demo—unavailable to book</strong>
        <p>This is an example listing with illustrative prices and location, not a real parking space.</p>
      </div>
      <button type="button" className="ps-host-demo-back" onClick={onClose}>Back to available parking</button>
    </div>
    <div className="ps-host-demo-intro">
      <div>
        <h1 ref={overviewHeading} tabIndex={-1}>Picture your driveway on MyParkShare</h1>
        <p>Explore how Drivers could discover your space, see your photos and compare the booking options you choose to offer.</p>
      </div>
      <button type="button" className="ps-host-demo-primary" onClick={onHostClick}>Become a Host</button>
    </div>
    {opened ? <div className="ps-host-demo-detail">
      <button type="button" className="ps-host-demo-back" onClick={() => setOpenedId(null)}>Back to demo map</button>
      <span className="ps-host-demo-badge">Example listing · unavailable to book</span>
      <h2 ref={detailHeading} tabIndex={-1}>{opened.title}</h2>
      <p className="ps-host-demo-location">Illustrative location—this example does not identify a real driveway for rent.</p>
      <div className="ps-host-demo-detail-grid">
        <div>
          <div className="ps-host-demo-gallery">
            {opened.photos.map((src, index) => <DemoListingImage key={src} src={src} alt={index === 0 ? opened.photoAlt : 'Example parking layout'} />)}
          </div>
          <h3>About this example</h3>
          <p>{opened.description}</p>
          <ul className="ps-host-demo-features">{opened.features.map(feature => <li key={feature}>{feature}</li>)}</ul>
          <h3>Parking details</h3>
          <p>{opened.spaces} example parking {opened.spaces === 1 ? 'spot' : 'spots'} offered for rent · Host-set availability</p>
          <p>{opened.accessInstructions}</p>
        </div>
        <aside className="ps-host-demo-detail-pricing" aria-label="Example booking options">
          <ExampleRates listing={opened} />
          <p>Hosts choose their own prices and which booking options to offer.</p>
          <div className="ps-host-demo-no-booking"><strong>Preview only</strong><span>This example cannot be reserved or paid for.</span></div>
          <button type="button" className="ps-host-demo-primary" onClick={onHostClick}>List your own space</button>
        </aside>
      </div>
    </div> : <div className="ps-host-demo-explore">
      <div ref={mapContainer} className="ps-host-demo-map" aria-label="Demo map with an illustrative location">
        <MapComponent
          demoMode
          listings={HOST_DEMO_LISTINGS}
          selected={selected}
          onSelect={listing => setSelectedId(HOST_DEMO_LISTINGS.some(example => example.id === listing?.id) ? listing.id : null)}
          onViewListing={listing => viewExample(listing)}
        />
        <span className="ps-host-demo-map-label">Illustrative location · no real parking availability</span>
      </div>
      <div className="ps-host-demo-cards" aria-label="Example driveway listing">
        {HOST_DEMO_LISTINGS.map(listing => <article key={listing.id} className={`ps-host-demo-card${selectedId === listing.id ? ' is-selected' : ''}`}>
          <div className="ps-host-demo-card-media">
            <img className="ps-host-demo-card-photo" src={listing.img} alt={listing.photoAlt} loading="lazy" />
            <DemoListingImage className="ps-host-demo-card-layout-thumbnail" src="/driveway-template.png" alt="Example parking layout" loading="lazy" />
          </div>
          <div className="ps-host-demo-card-copy">
            <span className="ps-host-demo-badge">Example listing · unavailable to book</span>
            <h2>{listing.title}</h2>
            <p className="ps-host-demo-location">{listing.address}</p>
            <p>{listing.description}</p>
            <ExampleRates listing={listing} />
            <div className="ps-host-demo-card-actions">
              <button type="button" className="ps-host-demo-back" onClick={() => { setSelectedId(listing.id); mapContainer.current?.scrollIntoView?.({behavior: 'smooth', block: 'nearest'}); }}>Show example on map</button>
              <button type="button" className="ps-host-demo-primary" ref={node => { if (node) exampleButtons.current.set(listing.id, node); else exampleButtons.current.delete(listing.id); }} onClick={() => viewExample(listing)}>View example</button>
            </div>
          </div>
        </article>)}
      </div>
    </div>}
  </section>;
}
