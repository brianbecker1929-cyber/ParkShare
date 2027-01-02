import HostEarningsEstimator from "./components/HostEarningsEstimator.jsx";
import HostPricingPanel from "./components/HostPricingPanel.jsx";
import ParkingSearchDates from "./components/ParkingSearchDates.jsx";
import BookingPricingDetails from "./components/BookingPricingDetails.jsx";
import GuestBookingPage from "./components/GuestBookingPage.jsx";
import HostDemoPreview from "./components/HostDemoPreview.jsx";
import {ListingRatesOverview, ListingParkingLayoutOverview} from "./components/ListingOverviewPanels.jsx";
import {emptyGuestCheckout,validateGuestCheckout,guestVehiclePreview} from './lib/guestCheckout.js';
import {bookingPricingSummary} from "./lib/bookingPricingPresentation.js";
import {parkingSearchSelection,searchParkingQuote,compareSearchParkingTotals} from "./lib/parkingSearchPricing.js";
import {useExtensionPrice} from "./lib/useExtensionPrice.js";
import {listingTariff,listingPricingWrite,listingRateOptions,tariffFromOptions,displayListingRate,quoteListing,pricingLineLabel,listingRateSummary} from "./lib/listingPricing.js";
import {parkingCalendarMonthEnd} from "./lib/parkingPricing.js";
import {departureCalendarDate,endHourForDate,endHourForInstant} from "./lib/parkingBookingSelection.js";
import {validatePreviewRates} from "./lib/parkingPricingPreview.js";
import OwnershipDocumentStep from "./components/OwnershipDocumentStep.jsx";
import HostApplicationsView from "./components/HostApplicationsView.jsx";
import {canReviewHostApplications,submitHostApplication} from "./lib/hostApplication.js";
import {CANCELLATION_REASONS} from "./lib/cancellationReasons.js";
import {newScheduledCancellationPolicy,SHORT_STAY_CANCELLATION_POLICY,bookingCancellationNoticeMs,cancellationNoticeLabel,scheduledCancellationText} from "./lib/bookingCancellation.js";
import {createHostListingJournal, listingEditMatches, listingSettingsMatch} from "./lib/hostListingState.js";
import ListingAvailabilityEditor from "./components/ListingAvailabilityEditor.jsx";
import {HOME_HERO_IMAGE, HOME_HERO_AVIF_SRC_SET} from "./lib/homeHeroImage.js";
import {LISTING_FEATURE_OPTIONS,editableListingAvailability,listingScheduleError} from "./lib/listingSettings.js";
import ListingFeatureFields from "./components/ListingFeatureFields.jsx";
import HostOnboarding from "./components/HostOnboarding.jsx";
import DeferredAuth from "./components/DeferredAuth.jsx";
import HostProfileView from "./components/HostProfileView.jsx";
import {useListingBookability} from "./lib/useListingBookability.js";
import {bookingReadinessMessage} from "./lib/bookingReadiness.js";
import {VEHICLE_TYPES} from "./lib/vehicleTypes.js";
import {validateBookingVehicle} from "./lib/bookingVehicle.js";
import {saveBookingVehicle} from "./lib/saveBookingVehicle.js";
import React, { useState, useEffect, useLayoutEffect, useRef, useId, useMemo, useCallback, Component } from "react";
import { createPortal } from "react-dom";
const RefundManager = React.lazy(() => import("./components/RefundManager.jsx"));
import { GoogleMap, useJsApiLoader, OverlayView, Rectangle, Marker } from "@react-google-maps/api";
import { supabase, updateRecoveryPasswordForAccount } from "./lib/supabaseClient";
import { RECOVERY_SESSION_CHANGED } from "./lib/passwordRecovery";
import { validateCanadianPostalCode } from "./lib/canadianPostalCode";
import { createAuthSessionSynchronizer } from "./lib/authSessionSync";
import { calculateBookingAmounts } from "../api/_booking-rules.js";
import { fetchPublicParkingPage } from "./lib/publicParkingPage";
import { publicListingCoverUrl } from "./lib/publicListings";
import { fetchPrivateCoverDataUrl } from "./lib/privateListingPhotos";
import { createMessageConversation, messageConversationKey } from "./lib/messageConversation";
import { validId } from "./lib/privateListingAccess";
import { hasListingCoordinates, changeListingAddress } from "./lib/listingLocation";
import { satelliteSpotPoint, satelliteSpotBounds } from "./lib/satelliteSpotDrawing";
import { validateEventSubmissionForm } from "./lib/eventSubmissionValidation";
import { requestPropertyTimeZone } from "./lib/hostListingPublish";
import { createListingPublication } from "./lib/listingPublicationAttempt";
import { deleteHostListing } from "./lib/listingDeletion";
import { hostTransactionPresentation, hostEarnedTotal, hostEarningsContribution } from "./lib/hostTransactions";
import { transactionDateDetails } from "./lib/transactionDetails";
import { availabilityRequestKey, canChooseListingSpot, listingSpotStatusText, listingAvailabilityMessage, cancelledCheckoutHold, cancelledExtensionCheckoutHold } from "./lib/spotAvailability";
import { formatBookNowTimes } from "./lib/bookNowTimes";
import { validateBookingDuration, MAX_BOOKING_HOURS } from "./lib/bookingDuration";
import { validateScheduledBooking, invalidScheduledHours } from "./lib/scheduledBooking.js";
import { getListingSpotLayout } from "./lib/listingSpotLayout";
import { localCalendarDate, futureBookingDate } from "./lib/bookingCalendarDate";
import { MAX_LISTING_PHOTOS, isListingImageUrl, validateListingPhoto } from "./lib/listingPhotos";
import { validateHourlyRate, NEW_LISTING_MAX_HOURLY_RATE_CAD } from "./lib/listingPrice";
import { emptyAuthForm, isUnconfirmedEmailError, MIN_NEW_PASSWORD_LENGTH, signupOutcome } from "./lib/authFormBasics.js";
import { validateAuthForm, validateNewPassword } from "./lib/authValidation.js";
import {
  getAvailableNavigationProviders,
  getPreferredNavigationProvider,
  hasNavigationDestination,
  openNavigation,
  savePreferredNavigationProvider,
} from "./lib/navigation";
import { buildRideshareUrl, formatRideshareTime, formatSuggestedPickupTime, RIDESHARE_PICKUP_BUFFER_MINUTES } from "./lib/rideshare";
import { computeDrivingRoute, getEstimatedArrivalDate } from "./lib/drivingTime";
import { formatBookingTimeRemaining, getBookingDisplayStatus, cancellationDeadlineError } from "./lib/bookingTime";
import { matchesBookingDateRange } from "./lib/bookingDateFilter";
import { parseMessageBookingId, bookingMessageListing, bookingMessageThread } from "./lib/bookingMessage";
import { buildWalkingLabel, computeWalkingRoutes, estimateWalkingMinutes } from "./lib/walkingTime";
import { PARKING_SEARCH_RADIUS_KM, matchesParkingText, nearbyParkingListings, parkingSearchEmptyState, validParkingCoordinate, parkingDistanceKm } from "./lib/parkingSearch";
import { RESTAURANT_CUISINES, buildRestaurantSearchText, chooseRandomRestaurant, normalizeRestaurantPlace } from "./lib/restaurants";
import {
  EVENT_ARRIVAL_BUFFER_MINUTES,
  EVENT_CATEGORIES,
  EVENT_DEPARTURE_BUFFER_MINUTES,
  bookingEventFromRow,
  filterEvents,
  formatEventSchedule,
  getEventParkingSuggestion,
  normalizeEventRow,
} from "./lib/events";
import { MAX_GUEST_VEHICLES, getBookableVehicles, getDriverProfileCompletion, normaliseDriverProfile, validateDriverProfile } from "./lib/driverProfile";
import { VEHICLE_COLOURS, VEHICLE_MAKES, VEHICLE_MODELS } from "./lib/vehicleOptions";
import { formatVehicleVisualSummary, getVehicleAssetPath, getVehicleBodyType, getVehicleColourName, hasDedicatedVehicleColourAsset } from "./lib/vehicleVisuals";
import { hasDrivewayVehicle } from "./lib/drivewayCar";
import { SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_PHONE_URI, PLATFORM_GST_HST_NUMBER } from "./lib/supportContact";
import { premiumVehicleUrl } from "./lib/premiumVehicle";
import { getRouteForState, getRouteFromPath, updateRouteMetadata } from "./lib/routes";
import { AVAILABILITY_DAYS, createAvailabilityPreset, formatAvailabilitySummary, hasAnyAvailability, normalizeAvailability } from "./lib/listingAvailability";
import LegalAgreement, {LegalAgreementText} from './components/LegalAgreement.jsx';
import {LEGAL_POLICY_PREVIEW,LEGAL_ACCEPTANCE_QA,LEGAL_POLICY_FINAL_RELEASE,LEGAL_POLICY_PUBLISHED,LEGAL_POLICY_EFFECTIVE_DATE,LEGAL_POLICY_CUSTOMER_SERVICE_EMAIL,LEGAL_SUPPLIER_ADDRESS,LEGAL_DRAFT_VERSION,legalAgreementPath,legalAcceptancePayload,recordLegalAcceptance} from './lib/legalPolicy.js';
import { addCalendarDays, dateInScheduleTimezone, isCalendarDate, validateHostAvailabilityExceptions, validateHostExceptionDates } from "./lib/availabilityExceptionDates";

const LegalPolicyPage = React.lazy(() => import("./legal/LegalPolicyPage.jsx"));

// Palette: official ParkShare brand — navy (#0E1B2E) and amber (#FFC107),
// the same pair used in the logo/app icon and Parker's uniform. Warm
// neutrals and moss/hazard stay as supporting accents for status states.
const C = {
  navy: "#0E1B2E", warmWhite: "#FAF7F0", concrete: "#E3DDC9",
  amber: "#FFC107", moss: "#3F7A5E", mossLight: "#E9F2ED",
  amberLight: "#FFF8E1", muted: "#71695A", white: "#fff",
  red: "#C53030", redLight: "#FFF5F5", hazard: "#E2571C",
};

// Shared responsive mascot renderer. Each mascot library keeps matching
// 480px / 768px / 1122px transparent WebP exports under public/<family>/web.
// The browser chooses the smallest suitable file through srcSet, keeping
// mobile pages light without maintaining separate markup on every screen.
function ResponsiveMascot({
  family,
  name,
  alt = "",
  className = "",
  hero = false,
  sizes = "(max-width: 600px) 90vw, (max-width: 1000px) 60vw, 600px",
  decorative = false,
}) {
  const base = `/${family}/web`;
  const resolvedAlt = decorative ? "" : alt;

  return (
    <img
      className={`ps-responsive-mascot ${className}`.trim()}
      src={`${base}/768px/${name}-768.webp`}
      srcSet={`${base}/480px/${name}-480.webp 480w, ${base}/768px/${name}-768.webp 768w, ${base}/1122px/${name}-1122.webp 1122w`}
      sizes={sizes}
      width="1122"
      height="1402"
      alt={resolvedAlt}
      aria-hidden={decorative ? "true" : undefined}
      loading={hero ? "eager" : "lazy"}
      fetchPriority={hero ? "high" : "auto"}
      decoding="async"
      draggable={false}
    />
  );
}

function VehicleBadge({ vehicle, compact = false, standalone = false }) {
  const bodyType = getVehicleBodyType(vehicle);
  const colour = getVehicleColourName(vehicle);
  const hasDedicatedColourAsset = hasDedicatedVehicleColourAsset(vehicle);
  const label = formatVehicleVisualSummary(vehicle) || "Vehicle";

  return (
    <span
      className={`ps-vehicle-badge${standalone ? " is-standalone" : compact ? " is-compact" : ""}`}
      data-vehicle-body={bodyType}
      data-vehicle-colour={colour}
      data-vehicle-artwork={hasDedicatedColourAsset ? "dedicated" : "filtered"}
      role="img"
      aria-label={`${label} vehicle icon`}
    >
      <img src={getVehicleAssetPath(vehicle)} alt="" aria-hidden="true" loading="lazy" decoding="async" />
    </span>
  );
}

// The same colour-accurate top-down artwork used in the email image renderer.
function DrivewayCarVisual({ vehicle }) {
  if (!hasDrivewayVehicle(vehicle)) return null;
  return <img className="ps-driveway-car-roof" src={premiumVehicleUrl(vehicle)} alt={`Premium top-down view of ${formatVehicleVisualSummary(vehicle) || "selected car"}`} draggable={false} loading="lazy" decoding="async" />;
}

function BookingVehicleVisual({ vehicle }) {
  if (!vehicle) return null;
  const plate = String(vehicle.licensePlate || vehicle.license_plate || "").trim().toUpperCase();
  const label = formatVehicleVisualSummary(vehicle) || "Booked vehicle";
  const hasVehicleSnapshot = Boolean(
    plate
    || vehicle.vehicleMake || vehicle.vehicle_make
    || vehicle.vehicleModel || vehicle.vehicle_model
    || vehicle.vehicleColour || vehicle.vehicle_colour,
  );
  if (!hasVehicleSnapshot) return null;

  return (
    <div className="ps-booking-vehicle-visual" aria-label={`${label}${plate ? `, licence plate ${plate}` : ""}`}>
      <VehicleBadge vehicle={vehicle} compact standalone />
      {plate && (
        <div className="ps-booking-license-plate" aria-hidden="true">
          <span className="ps-booking-license-plate-top">MYPARKSHARE</span>
          <strong>{plate}</strong>
          <span className="ps-booking-license-plate-bottom">RESERVED VEHICLE</span>
        </div>
      )}
    </div>
  );
}

function BookingSchedule({ date, endDate, startTime, endTime, duration, bookingEnd, isActive, currentTime, timeZoneLabel }) {
  const timeRemaining = isActive ? formatBookingTimeRemaining(bookingEnd, currentTime) : "";
  return (
    <div className={`ps-booking-schedule${isActive ? " has-countdown" : ""}`} aria-label={`Reservation date ${date}, starts ${startTime}, ends ${endDate ? endDate + " " : ""}${endTime}, duration ${duration}${timeZoneLabel ? `, ${timeZoneLabel}` : ""}${isActive ? `, ${timeRemaining} remaining` : ""}`}>
      <div className="ps-booking-schedule-cell is-date">
        <span>Date</span>
        <strong>{date}</strong>
      </div>
      <div className="ps-booking-schedule-cell is-start">
        <span>Starts</span>
        <strong>{startTime}</strong>
      </div>
      <div className="ps-booking-schedule-cell is-end">
        <span>Ends</span>
        <strong>{endTime}{endDate && <small style={{display:"block",fontSize:11,marginTop:3}}>{endDate}</small>}</strong>
      </div>
      <div className="ps-booking-schedule-cell is-duration">
        <span>Duration</span>
        <strong>{duration}</strong>
      </div>
      {isActive && (
        <div className="ps-booking-schedule-cell is-remaining">
          <span>Time remaining</span>
          <strong role="timer">{timeRemaining}</strong>
        </div>
      )}
      {timeZoneLabel && <div style={{ gridColumn: "1 / -1", padding: "5px 10px", fontSize: 11, color: C.white, borderTop: "1px solid rgba(255,255,255,.16)" }}>{timeZoneLabel}</div>}
    </div>
  );
}

function EventDestinationSummary({ event, booking = false }) {
  if (!event) return null;
  const schedule = formatEventSchedule(event);
  return (
    <section className={`ps-event-destination-summary${booking ? " is-booking" : ""}`} aria-label={`Event: ${event.name}`}>
      <div className="ps-event-destination-icon" aria-hidden="true">
        {event.imageUrl ? <img src={event.imageUrl} alt="" loading="lazy" decoding="async" /> : "🎟️"}
      </div>
      <div className="ps-event-destination-copy">
        <span>{booking ? "Parking for" : "Selected event"}</span>
        <strong>{event.name}</strong>
        <small>{schedule.full}</small>
        <small>{event.venueName ? `${event.venueName} · ` : ""}{event.address}</small>
      </div>
      {event.sourceUrl ? (
        <a href={event.sourceUrl} target="_blank" rel="noreferrer">Event details ↗</a>
      ) : event.source ? (
        <em>Source: {event.source}</em>
      ) : null}
      {(event.closureNotice || event.accessNotes) && (
        <div className="ps-event-access-warning">
          <strong>{event.closureNotice ? "⚠️ Event-day access" : "Arrival note"}</strong>
          <span>{event.closureNotice || event.accessNotes}</span>
          {event.closureNotice && event.accessNotes && <small>{event.accessNotes}</small>}
        </div>
      )}
    </section>
  );
}

function buildAppUser(profile, authUser) {
  const metadata = authUser?.user_metadata || {};
  const driverProfile = normaliseDriverProfile({
    name: profile?.name || metadata.name || "MyParkShare Driver",
    phone: metadata.phone || "",
    vehicleDetails: metadata.vehicle_details || "",
    vehicleType: metadata.vehicle_type || "",
    vehicleMake: metadata.vehicle_make || "",
    vehicleModel: metadata.vehicle_model || "",
    vehicleColour: metadata.vehicle_colour || "",
    licensePlate: metadata.license_plate || "",
    guestVehicles: metadata.guest_vehicles || [],
  });
  return {
    id: profile?.id || authUser?.id,
    name: driverProfile.name,
    email: authUser?.email || "",
    createdAt: authUser?.created_at || null,
    isParkShareStaff: authUser?.app_metadata?.parkshare_staff === true,
    canReviewHostApplications: canReviewHostApplications(authUser),
    role: profile?.role || metadata.role || "driver",
    phone: driverProfile.phone,
    vehicleDetails: driverProfile.vehicleDetails,
    vehicleType: driverProfile.vehicleType,
    vehicleMake: driverProfile.vehicleMake,
    vehicleModel: driverProfile.vehicleModel,
    vehicleColour: driverProfile.vehicleColour,
    licensePlate: driverProfile.licensePlate,
    guestVehicles: driverProfile.guestVehicles,
    profileComplete: getDriverProfileCompletion(driverProfile).complete,
  };
}

// Guards the new satellite-map features (which depend on Google's Maps JS SDK
// loading correctly) so that if anything in there throws, the person sees the
// old, proven-working spot picker instead of a blank crashed page.
class SpotMapBoundary extends Component {
  constructor(props) { super(props); this.state = { hasError: false }; }
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(error, info) { console.error("Satellite spot view crashed — falling back:", error, info); this.props.onFallback?.(); }
  render() { return this.state.hasError ? this.props.fallback : this.props.children; }
}

const PARKER = {
  signfinal: "/parker/parker-signfinal.png",
  fullbody: "/parker/parker-fullbody.png",
  signpose: "/parker/parker-signpose.png",
  waving: "/parker/parker-waving.png",
  face: "/parker/parker-face.png",
  headset: "/parker/parker-headset.png",
  helpful: "/parker/Parker-Helpful.png",
  customerCare: "/parker/Parker-Customer-Care-Fullbody.png",
  thankyou: "/parker/parker-thankyou.png",
  thinking: "/parker/parker-thinking.png",
  welcome: "/parker/parker-welcome.png",
  homeWave: "/parker/parker-home-wave.png",
  success: "/parker/parker-success.png",
  savings: "/parker/parker-savings.png",
  icon: "/parker/parker-icon.png",
  aboutPointing: "/parker/parker-about-pointing.png",
  aboutWaving: "/parker/parker-about-waving.png",
  aboutThumbsUp: "/parker/parker-about-thumbs-up.png",
};


const REVIEWS_DATA = {
  1: [
    { id: 1, user: "Tom B.", rating: 5, date: "Jun 10, 2026", text: "Perfect spot, exactly as described. Easy access and Sarah was super responsive." },
    { id: 2, user: "Maria G.", rating: 5, date: "May 28, 2026", text: "Loved it! Covered spot kept my car out of the rain. Will book again." },
    { id: 3, user: "Raj P.", rating: 4, date: "May 14, 2026", text: "Great driveway, gate code came right on time. Dock one star only because street was tricky to find." },
  ],
  2: [
    { id: 1, user: "Chen W.", rating: 5, date: "Jun 15, 2026", text: "Huge driveway, fits my SUV no problem. James was friendly and quick to reply." },
    { id: 2, user: "Aisha M.", rating: 4, date: "Jun 1, 2026", text: "Good value near the stadium. Would recommend." },
  ],
  3: [
    { id: 1, user: "Luke D.", rating: 5, date: "Jun 18, 2026", text: "Absolutely flawless. Gated and secure — exactly what I needed." },
  ],
};

const INITIAL_THREADS = {
  1: [
    { id: 1, from: "host", text: "Hi! The driveway is easy to find — just look for the blue gate.", ts: "Yesterday 10:14am" },
    { id: 2, from: "me", text: "Great, thanks! Is there a code for the gate?", ts: "Yesterday 10:20am" },
    { id: 3, from: "host", text: "Yes, I'll send it 30 min before your booking starts 👍", ts: "Yesterday 10:22am" },
  ],
  2: [
    { id: 1, from: "me", text: "Hey James, is this spot available on weekends?", ts: "Jun 20, 9:01am" },
    { id: 2, from: "host", text: "Yes, fully available! Book anytime.", ts: "Jun 20, 9:15am" },
  ],
};

// ─── Shared UI ────────────────────────────────────────────────────────────────
// Renders the host's actual first uploaded photo when there is one, falling
// back to the simple emoji icon for listings that don't have a photo yet.
function ListingThumb({ listing, size, fontSize, style }) {
  const [failedImage, setFailedImage] = useState(null);
  const isPhoto = isListingImageUrl(listing.img);
  if (isPhoto && failedImage !== listing.img) {
    return <img src={listing.img} alt={listing.title || "Driveway"} loading="lazy" decoding="async" onError={() => setFailedImage(listing.img)} style={{ width: size ?? "100%", height: size ?? "100%", objectFit: "cover", ...style }} />;
  }
  return <span style={{ fontSize: fontSize ?? size, lineHeight: 1, ...style }}>{isListingImageUrl(listing.img) ? "🏠" : listing.img || "🏠"}</span>;
}

function ListingPhotoGallery({listing}) {
  const [gallery, setGallery] = useState(null);
  const [selectedPhoto, setSelectedPhoto] = useState(0);
  const [enlarged, setEnlarged] = useState(false);
  const trigger = useRef(null);
  const initial = [listing.img, ...(Array.isArray(listing.photos) ? listing.photos : [])].filter(isListingImageUrl);
  const fallback = [...new Set(initial)].slice(0,MAX_LISTING_PHOTOS);
  const photos = gallery?.id === listing.id ? gallery.photos : fallback;
  const photo = photos[Math.min(selectedPhoto,photos.length - 1)];
  useEffect(() => {
    setSelectedPhoto(0); setEnlarged(false);
    if (!/^\/api\/listing-photo\?listingId=[1-9]\d*$/.test(listing.img || '')) return;
    const controller = new AbortController();
    const id = String(listing.id).replace(/^db-/, '');
    fetch(`/api/listing-photos?listingId=${encodeURIComponent(id)}`,{signal:controller.signal})
      .then(async response => {
        if (!response.ok) return;
        const data = await response.json();
        if (!controller.signal.aborted && Array.isArray(data.photos)) setGallery({id:listing.id,photos:data.photos.filter(isListingImageUrl).slice(0,MAX_LISTING_PHOTOS)});
      }).catch(() => {});
    return () => controller.abort();
  },[listing.id,listing.img]);
  return <section aria-label="Driveway photos" style={{marginBottom:20}}>
    <div style={{background:`linear-gradient(135deg, ${C.navy}, #33465A)`,borderRadius:14,height:240,display:'flex',alignItems:'center',justifyContent:'center',fontSize:80,overflow:'hidden',position:'relative'}}>
      <ListingThumb listing={{...listing,img:photo || '🏠'}} fontSize={80} />
      {photo && <button ref={trigger} type="button" onClick={() => setEnlarged(true)} aria-label="Enlarge driveway photo" style={{position:'absolute',right:12,bottom:12,border:0,borderRadius:8,padding:'9px 12px',background:C.white,color:C.navy,fontSize:14,lineHeight:1.2,minHeight:44,fontWeight:700,cursor:'pointer'}}>View photo</button>}
    </div>
    {photos.length > 1 && <div aria-label="Choose a driveway photo" style={{display:'flex',gap:8,marginTop:8,overflowX:'auto'}}>
      {photos.map((src,index) => <button key={src} type="button" aria-label={`View photo ${index + 1} of ${photos.length}`} aria-pressed={src === photo} onClick={() => setSelectedPhoto(index)} style={{width:72,height:60,flexShrink:0,padding:0,overflow:'hidden',borderRadius:8,border:`3px solid ${src === photo ? C.amber : C.concrete}`,cursor:'pointer'}}><ListingThumb listing={{...listing,img:src}} /></button>)}
    </div>}
    {enlarged && photo && <Modal nativeModal title="Driveway photo" returnFocus={() => trigger.current} onClose={() => setEnlarged(false)}>
      <ListingThumb listing={{...listing,img:photo}} style={{width:'100%',height:'auto',maxHeight:'65dvh',objectFit:'contain'}} />
    </Modal>}
  </section>;
}

function Badge({ children, color = C.moss }) {
  return (
    <span style={{
      background: color === C.moss ? C.mossLight : C.amberLight,
      color, fontSize: 11, fontWeight: 600, padding: "2px 8px",
      borderRadius: 20, letterSpacing: "0.03em",
    }}>{children}</span>
  );
}

// Signature element: prices read like hand-stenciled curb numbers —
// a solid border and a slight hand-painted tilt, not a flat pill.
function PriceTag({ price, pricingTariff, searchQuote, size = "md" }) {
  const displayed=displayListingRate({price,pricingTariff,searchQuote});
  const dims = size === "sm"
    ? { pad: "2px 7px", font: 11, sub: 8 }
    : size === "lg"
      ? { pad: "6px 14px", font: 20, sub: 11 }
      : { pad: "4px 10px", font: 13, sub: 9 };
  return (
    <span style={{
      display: "inline-flex", alignItems: "baseline", gap: 2,
      background: C.warmWhite, color: C.navy, fontFamily: "'Poppins', sans-serif",
      fontWeight: 800, fontSize: dims.font, padding: dims.pad, borderRadius: 6,
      border: "2px solid " + C.navy, transform: "rotate(-1.5deg)", flexShrink: 0,
    }}>
      {money(displayed.amount)}<span style={{ fontSize: dims.sub, fontWeight: 600, color: C.muted }}>{displayed.suffix === "total" ? " total" : `/${displayed.suffix}`}</span>
    </span>
  );
}

function WalkingTimeLabel({ label, className = "" }) {
  if (!label) return null;
  const fullLabel = label.replace(/^🚶\s*/, "");
  const visibleLabel = fullLabel.replace(" min walk", " min");
  const accessibleLabel = fullLabel.replace("≈", "approximately");

  return (
    <span className={`ps-walking-time-label ${className}`.trim()} aria-label={`Walking time: ${accessibleLabel}`}>
      <span className="ps-walking-time-tag" aria-hidden="true">WALK</span>
      <span>{visibleLabel}</span>
    </span>
  );
}

function Stars({ rating, size = 13 }) {
  return (
    <span style={{ color: C.amber, fontWeight: 700, fontSize: size }}>
      {"★".repeat(Math.round(rating))}{"☆".repeat(5 - Math.round(rating))}
    </span>
  );
}

// Parker as a guide, not just a mascot: a small speech-bubble callout that
// can drop into any screen with a contextual tip, nudge, or explanation.
// `pose` picks which Parker art to show (defaults to the thinking pose,
// since a tip is Parker noticing something and saying so). `circle` opts
// into a small face-focused circular crop instead of the full uncropped
// image — better for full-body art (like the sign-holding pose) shown at
// small sizes, where the whole figure just reads as visual noise.
function ParkerTip({ children, pose = "thinking", circle = false, style }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 10, ...style }}>
      {circle ? (
        <img src={PARKER[pose] || PARKER.thinking} alt="Parker" style={{ width: 60, height: 60, borderRadius: "50%", border: "2px solid " + C.navy, objectFit: "cover", objectPosition: "top", flexShrink: 0, background: C.amber }} />
      ) : (
        <img src={PARKER[pose] || PARKER.thinking} alt="Parker" style={{ height: 99, width: "auto", objectFit: "contain", flexShrink: 0 }} />
      )}
      <div style={{ position: "relative", background: C.navy, color: C.white, borderRadius: 14, borderTopLeftRadius: 4, padding: "10px 14px", fontFamily: "'Poppins', sans-serif", fontWeight: 600, fontSize: 12.5, lineHeight: 1.5, flex: 1 }}>
        {children}
      </div>
    </div>
  );
}

// ─── Valet Mascot SVG ─────────────────────────────────────────────────────────
function Btn({ children, onClick, variant = "primary", disabled, full, small }) {
  const base = {
    border: "none", borderRadius: 8, fontWeight: 700, cursor: disabled ? "default" : "pointer",
    fontFamily: "'Poppins', sans-serif", width: full ? "100%" : undefined,
    padding: small ? "8px 16px" : "12px 22px", fontSize: small ? 12 : 14,
    transition: "opacity 0.15s",
    opacity: disabled ? 0.45 : 1,
  };
  const variants = {
    primary: { background: C.navy, color: C.white },
    amber: { background: C.amber, color: C.white },
    outline: { background: "none", border: "1.5px solid "+C.navy, color: C.navy },
    ghost: { background: "none", color: C.muted },
    moss: { background: C.moss, color: C.white },
    pill: { background: C.amber, border: "2px solid "+C.white, color: C.navy, borderRadius: 20 },
  };
  return <button disabled={disabled} onClick={disabled ? undefined : onClick} style={{ ...base, ...variants[variant] }}>{children}</button>;
}

function Modal({ children, onClose, title, nativeModal = false, returnFocus }) {
  const panelStyle = { background: C.white, borderRadius: 16, width: "100%", maxWidth: 480, maxHeight: "90vh", overflowY: "auto", fontFamily: "'Poppins', sans-serif", boxShadow: "0 20px 60px rgba(0,0,0,0.25)" };
  const content = <>
        <div style={{ padding: "18px 22px", borderBottom: "1px solid "+C.concrete, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <div style={{ fontWeight: 700, color: C.navy, fontSize: 16, minWidth: 0, overflowWrap: "anywhere" }}>{title}</div>
          <button className="ps-tap-target" onClick={onClose} aria-label={`Close ${title}`} style={{ background: C.concrete, border: "none", borderRadius: "50%", width: 44, height: 44, flexShrink: 0, padding: 0, cursor: "pointer", fontSize: 16, color: C.muted }}>×</button>
        </div>
        <div style={{ padding: "20px 22px" }}>{children}</div>
      </>;
  if (nativeModal) return <NativeDialog title={title} onClose={onClose} returnFocus={returnFocus} className="ps-navigation-modal"
    style={{ ...panelStyle, position: "fixed", inset: 0, margin: "auto", width: "calc(100% - 40px)", border: 0, padding: 0 }}>
    {content}
  </NativeDialog>;
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(27,42,59,0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2000, padding: 20 }}>
      <div role="dialog" aria-modal="true" aria-label={title} style={panelStyle}>
        {content}
      </div>
    </div>
  );
}

function NavigationChooser({ request, preferredProvider, onChoose, onClose }) {
  if (!request?.listing) return null;

  const providers = getAvailableNavigationProviders();
  const isPreview = request.mode === "preview";
  const approximate = request.listing.locationPrecision === "approximate";
  const destinationAvailable = hasNavigationDestination(request.listing);
  const descriptions = {
    waze: "Live traffic, road reports, and driving guidance",
    google: "Driving directions in Google Maps",
    apple: "Driving directions in Apple Maps",
  };

  return (
    <Modal nativeModal title={isPreview ? "Preview route to parking" : "Navigate to your parking space"} onClose={onClose}>
      <div className="ps-navigation-chooser">
        {destinationAvailable ? <p>
          {isPreview
            ? approximate ? "Choose an app to preview an approximate route to this parking area." : "Choose an app to preview the route to this driveway's exact location."
            : "Choose your preferred navigation app. Your parking location is ready to open."}
        </p> : <p id="navigation-location-error" role="alert">
          {isPreview ? "A route preview is unavailable for this listing because its map location is missing. Choose another listing."
            : "Directions are unavailable because this reservation's location is missing. Please contact MyParkShare support."}
        </p>}
        <div className="ps-navigation-destination">
          <span aria-hidden="true">📍</span>
          <div>
            <strong>{request.listing.title || "Parking space"}</strong>
            <small>{request.listing.address || "Exact parking location"}</small>
          </div>
        </div>
        <div className="ps-navigation-provider-list">
          {providers.map(provider => (
            <button
              key={provider.id}
              type="button"
              className={`ps-navigation-provider is-${provider.id}`}
              disabled={!destinationAvailable}
              aria-describedby={!destinationAvailable ? "navigation-location-error" : undefined}
              style={!destinationAvailable ? { opacity: 0.5, cursor: "not-allowed" } : undefined}
              onClick={() => onChoose(provider.id)}
            >
              <span className="ps-navigation-provider-icon" aria-hidden="true">
                {provider.id === "waze"
                  ? <img src="/waze-icon.webp" alt="" />
                  : provider.id === "google"
                    ? <img src="/google-maps-icon.webp" alt="" />
                  : provider.shortLabel}
              </span>
              <span className="ps-navigation-provider-copy">
                <strong>{provider.label}</strong>
                <small>{descriptions[provider.id]}</small>
              </span>
              {preferredProvider === provider.id && <span className="ps-navigation-last-used">Last used</span>}
              <span className="ps-navigation-provider-arrow" aria-hidden="true">↗</span>
            </button>
          ))}
        </div>
        {destinationAvailable && <p className="ps-navigation-remember-note">
          MyParkShare remembers your selection for future <strong>Navigate to parking</strong> buttons. You can change it anytime.
        </p>}
        <button type="button" className="ps-navigation-cancel" onClick={onClose}>Cancel</button>
      </div>
    </Modal>
  );
}

function RidesharePickupCard({ listing }) {
  const { isLoaded: routesLoaded, loadError: routesLoadError } = useJsApiLoader({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY,
    libraries: GOOGLE_MAPS_LIBRARIES,
  });
  const [routeEstimate, setRouteEstimate] = useState(null);
  const [estimateLoading, setEstimateLoading] = useState(false);
  const [estimateError, setEstimateError] = useState("");
  if (!listing) return null;
  const uberUrl = buildRideshareUrl("uber", listing, {
    uberClientId: import.meta.env.VITE_UBER_CLIENT_ID,
  });
  const lyftUrl = buildRideshareUrl("lyft", listing, {
    lyftClientId: import.meta.env.VITE_LYFT_CLIENT_ID,
  });
  const pickupAddress = listing.address || "Your confirmed MyParkShare parking spot";
  const estimatedArrivalTime = routeEstimate ? formatRideshareTime(routeEstimate.arrival) : "";
  const suggestedPickupTime = routeEstimate ? formatSuggestedPickupTime(routeEstimate.arrival) : "";

  const estimatePickupTime = () => {
    if (estimateLoading) return;
    if (!routesLoaded || routesLoadError) {
      setEstimateError("The traffic estimate is not available right now.");
      return;
    }
    if (!navigator.geolocation) {
      setEstimateError("Current location is not available on this device.");
      return;
    }

    setEstimateLoading(true);
    setEstimateError("");
    navigator.geolocation.getCurrentPosition(
      async position => {
        try {
          const calculatedAt = new Date();
          const route = await computeDrivingRoute(
            { lat: position.coords.latitude, lng: position.coords.longitude },
            listing,
          );
          const arrival = getEstimatedArrivalDate(calculatedAt, route.minutes);
          if (!arrival) throw new Error("The estimated arrival time is unavailable");
          setRouteEstimate({ ...route, arrival, calculatedAt });
        } catch {
          setEstimateError("We couldn't calculate the drive from your current location.");
        } finally {
          setEstimateLoading(false);
        }
      },
      () => {
        setEstimateLoading(false);
        setEstimateError("Allow location access to calculate your pickup time.");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  return (
    <section className="ps-rideshare-card" aria-labelledby={`rideshare-title-${listing.id || "booking"}`}>
      <div className="ps-rideshare-heading">
        <span className="ps-rideshare-icon" aria-hidden="true">🚕</span>
        <div>
          <h3 id={`rideshare-title-${listing.id || "booking"}`}>Continue your trip</h3>
          <p>Get picked up from your MyParkShare parking spot.</p>
        </div>
      </div>

      <div className="ps-rideshare-pickup">
        <span aria-hidden="true">📍</span>
        <div>
          <strong>Pickup location</strong>
          <span>{pickupAddress}</span>
        </div>
      </div>

      {routeEstimate ? (
        <div className="ps-rideshare-time">
          <div className="ps-rideshare-time-row">
            <strong>Estimated arrival</strong>
            <span>{estimatedArrivalTime}</span>
          </div>
          <div className="ps-rideshare-time-row is-pickup">
            <strong>Suggested pickup</strong>
            <span>{suggestedPickupTime}</span>
          </div>
          <small>Approximately {RIDESHARE_PICKUP_BUFFER_MINUTES} minutes after arrival · based on current Google traffic</small>
          <button type="button" className="ps-rideshare-recalculate" onClick={estimatePickupTime}>Recalculate</button>
        </div>
      ) : (
        <div className="ps-rideshare-estimate-prompt">
          <strong>Suggested pickup</strong>
          <button type="button" onClick={estimatePickupTime} disabled={estimateLoading || !routesLoaded}>
            {estimateLoading ? "Calculating drive…" : "Use my location"}
          </button>
          <small>Uses your current location and Google traffic to estimate arrival, then adds {RIDESHARE_PICKUP_BUFFER_MINUTES} minutes.</small>
          {estimateError && <span role="alert">{estimateError}</span>}
        </div>
      )}

      <div className="ps-rideshare-provider-list" aria-label="Choose a rideshare provider">
        <a
          href={uberUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="ps-rideshare-provider is-uber"
          aria-label={`Open Uber with ${pickupAddress} as your pickup location`}
        >
          <img src="/rideshare/uber-logo.png" alt="Uber" loading="lazy" decoding="async" />
        </a>
        <a
          href={lyftUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="ps-rideshare-provider is-lyft"
          aria-label={`Open Lyft with ${pickupAddress} as your pickup location`}
        >
          <img src="/rideshare/lyft-logo.png" alt="Lyft" loading="lazy" decoding="async" />
        </a>
      </div>

      <p className="ps-rideshare-note">
        Confirm the pickup time, ride, fare, and payment directly with Uber or Lyft.
      </p>
    </section>
  );
}

// ─── Map ──────────────────────────────────────────────────────────────────────
// Great-circle distance between two lat/lng points, in miles.
function milesBetween(lat1, lng1, lat2, lng2) {
  const R = 3958.8, toRad = d => d * Math.PI / 180;
  const dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const GOOGLE_MAPS_LIBRARIES = ["places"]; // Stable reference shared by every map loader; spot rectangles use the core Maps API.

// Muted "curbside" map styling so Google's default map matches the app's palette.
const MAP_STYLE = [
  { elementType: "geometry", stylers: [{ color: "#F4F1E8" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#71695A" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#FAF7F0" }] },
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#FFFFFF" }] },
  { featureType: "road.arterial", elementType: "geometry", stylers: [{ color: "#F0EBDD" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#E3DDC9" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#BBD8E8" }] },
  { featureType: "landscape", elementType: "geometry", stylers: [{ color: "#E1EAD9" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
];

// Compact ParkShare locator: the pin stays visually anchored by its pointed
// tip, while the selected state reveals the listing's hourly price.
function ParkingMapPin({ listing, selected, onSelect, onViewListing, onPreviewRoute, demoMode = false }) {
  return (
    <div
      className="ps-map-parking-pin"
      style={{
        position: "relative",
        width: "var(--ps-pin-width)",
        height: "var(--ps-pin-height)",
        transform: `translate(-50%, -100%)${selected ? " scale(var(--ps-pin-selected-scale))" : ""}`,
        transformOrigin: "50% 100%",
        transition: "transform 0.16s ease",
        fontFamily: "'Poppins', sans-serif",
        zIndex: selected ? 2 : 1,
      }}
    >
      {selected && (
        <div
          className="ps-map-pin-popover"
          role="dialog"
          aria-label={`${demoMode ? "Demo preview" : "Preview"} of ${listing.title || "parking spot"}`}
          onClick={e => e.stopPropagation()}
          onPointerDown={e => e.stopPropagation()}
          onPointerUp={e => e.stopPropagation()}
          onTouchStart={e => e.stopPropagation()}
          onTouchEnd={e => e.stopPropagation()}
          style={{
          position: "absolute",
          left: "50%",
          bottom: "calc(var(--ps-pin-height) + 7px)",
          transform: "translateX(-50%)",
          width: 184,
          padding: 8,
          borderRadius: 12,
          border: `2px solid ${C.navy}`,
          background: C.white,
          color: C.navy,
          boxShadow: "0 2px 8px rgba(14,27,46,0.24)",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ width: 38, height: 38, borderRadius: 8, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, background: C.amberLight }}>
              {demoMode ? <img src={listing.img} alt="" width={38} height={38} style={{ objectFit: "cover" }} /> : <ListingThumb listing={listing} size={38} fontSize={23} />}
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{listing.title || "Parking spot"}</div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 5, marginTop: 2 }}>
                <span style={{ color: C.muted, fontSize: 9, fontWeight: 700 }}>{demoMode ? "Example listing" : <>★ {listing.rating ?? "New"}</>}</span>
                <span style={{ color: C.navy, fontSize: 12, fontWeight: 900 }}>{money(displayListingRate(listing).amount)}<span style={{ fontSize: 8, fontWeight: 700 }}>/{displayListingRate(listing).suffix}</span></span>
              </div>
            </div>
          </div>
          {demoMode && <p style={{ margin: "6px 0 0", color: C.navy, fontSize: 9, fontWeight: 700 }}>Demo — unavailable to book · Illustrative pricing</p>}
          {!demoMode && listing.searchPeriod && <p className="ps-search-quote-note">{listing.searchPricingError || `Selected dates · ${listing.timeZone || listing.time_zone} local time`}</p>}
          {!demoMode && listing.walkLabel && (
            <div className="ps-map-pin-walk-time">
              <WalkingTimeLabel label={listing.walkLabel} />
            </div>
          )}
          <div style={{ display: "grid", gridTemplateColumns: demoMode ? "1fr" : "1fr 1fr", gap: 5, marginTop: 7 }}>
            {!demoMode && <button
              type="button"
              onClick={e => { e.stopPropagation(); onPreviewRoute(listing); }}
              onPointerDown={e => e.stopPropagation()}
              onPointerUp={e => e.stopPropagation()}
              onTouchStart={e => e.stopPropagation()}
              onTouchEnd={e => e.stopPropagation()}
              style={{ padding: "6px 5px", border: `1.5px solid ${C.navy}`, borderRadius: 8, background: C.white, color: C.navy, fontFamily: "'Poppins', sans-serif", fontSize: 8.5, fontWeight: 800, cursor: "pointer" }}
            >
              ↗ Route
            </button>}
            <button
              type="button"
              onClick={e => { e.stopPropagation(); onViewListing(listing); }}
              onPointerDown={e => e.stopPropagation()}
              onPointerUp={e => e.stopPropagation()}
              onTouchStart={e => e.stopPropagation()}
              onTouchEnd={e => e.stopPropagation()}
              style={{ padding: "6px 5px", border: 0, borderRadius: 8, background: C.amber, color: C.navy, fontFamily: "'Poppins', sans-serif", fontSize: 8.5, fontWeight: 800, cursor: "pointer" }}
            >
              {demoMode ? "View example" : "View parking"}
            </button>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={e => { e.stopPropagation(); onSelect(listing); }}
        aria-label={`${demoMode ? "Demo example, illustrative price, " : ""}${listing.title || "Parking spot"}, ${money(displayListingRate(listing).amount)} ${listing.searchQuote ? "total for selected dates" : `per ${displayListingRate(listing).unit}`}${demoMode ? ", unavailable to book" : ""}${selected ? ", preview open" : ""}`}
        aria-expanded={selected}
        title={demoMode ? "Preview example — unavailable to book" : selected ? `${money(displayListingRate(listing).amount)}/${displayListingRate(listing).suffix} preview open` : "Preview parking spot"}
        style={{
          width: "100%", height: "100%", padding: 0, border: 0, background: "transparent",
          cursor: "pointer", filter: "drop-shadow(0 3px 4px rgba(14,27,46,0.28))",
          overflow: "visible",
        }}
      >
        <svg
          viewBox="0 0 36 46"
          width="100%"
          height="100%"
          aria-hidden="true"
          focusable="false"
          style={{ display: "block", overflow: "visible" }}
        >
          <path
            d="M18 1.5C8.9 1.5 1.5 8.9 1.5 18c0 11.6 11.2 23 16.5 27 5.3-4 16.5-15.4 16.5-27C34.5 8.9 27.1 1.5 18 1.5Z"
            fill={C.amber}
            stroke={C.navy}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <text
            className="ps-map-parking-pin-letter"
            x="18"
            y="24.2"
            textAnchor="middle"
            fill={C.navy}
            fontFamily="Poppins, Arial, sans-serif"
            fontSize="19"
            fontWeight="900"
          >P</text>
        </svg>
      </button>
    </div>
  );
}

function ListingsMap({ listings, selected, onSelect, onViewListing, onPreviewRoute, userLoc, onSearchCenterChange, demoMode = false }) {
  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY,
    libraries: GOOGLE_MAPS_LIBRARIES,
  });
  const [map, setMap] = useState(null);
  const withCoords = listings.filter(l => Number.isFinite(l.lat) && Number.isFinite(l.lng));
  const activeSelected = selected ? withCoords.find(l => String(l.id) === String(selected.id)) || null : null;
  // Keep the controlled initial center stable. Recreating it on every render
  // makes Google Maps jump back to the first listing after a selection.
  const initialCenter = useRef(userLoc || (withCoords[0]
    ? { lat: withCoords[0].lat, lng: withCoords[0].lng }
    : { lat: 43.6532, lng: -79.3832 }));
  const coordinateKey = withCoords.map(l => `${l.id}:${l.lat}:${l.lng}`).sort().join("|");

  useEffect(() => {
    if (!map || !window.google) return;
    // Explicit selection takes priority over the destination/overview on every
    // screen size, including when the map finishes loading after the click.
    if (activeSelected) {
      map.panTo({ lat: activeSelected.lat, lng: activeSelected.lng });
      if (window.matchMedia("(max-width: 899px)").matches) {
        const frame = window.requestAnimationFrame(() => map.panBy(0, -105));
        return () => window.cancelAnimationFrame(frame);
      }
      return;
    }
    if (userLoc) {
      map.panTo({ lat: userLoc.lat, lng: userLoc.lng });
      map.setZoom(14);
      return;
    }
    if (withCoords.length === 0) return;
    if (withCoords.length === 1) {
      map.panTo({ lat: withCoords[0].lat, lng: withCoords[0].lng });
      map.setZoom(14);
      return;
    }
    const bounds = new window.google.maps.LatLngBounds();
    withCoords.forEach(p => bounds.extend({ lat: p.lat, lng: p.lng }));
    map.fitBounds(bounds, 48);
  }, [map, coordinateKey, userLoc?.lat, userLoc?.lng,
    activeSelected?.id, activeSelected?.lat, activeSelected?.lng]);

  if (!import.meta.env.VITE_GOOGLE_MAPS_API_KEY) {
    return <div style={{ width: "100%", height: "100%", borderRadius: 12, background: "#F4F1E8", display: "flex", alignItems: "center", justifyContent: "center", color: C.muted, fontSize: 13, textAlign: "center", padding: 16 }}>Map unavailable — missing Google Maps API key</div>;
  }
  if (loadError) {
    return <div style={{ width: "100%", height: "100%", borderRadius: 12, background: "#F4F1E8", display: "flex", alignItems: "center", justifyContent: "center", color: C.red, fontSize: 13, textAlign: "center", padding: 16 }}>Couldn't load Google Maps</div>;
  }
  if (!isLoaded) {
    return <div style={{ width: "100%", height: "100%", borderRadius: 12, background: "#F4F1E8", display: "flex", alignItems: "center", justifyContent: "center", color: C.muted, fontSize: 13 }}>Loading map…</div>;
  }

  return (
    <div className="ps-listings-map" role={demoMode ? "region" : undefined} aria-label={demoMode ? "Demonstration map — illustrative locations only" : undefined} style={{ width: "100%", height: "100%", borderRadius: 12, overflow: "hidden", position: "relative" }}>
      <style>{`
        .ps-map-parking-pin {
          --ps-pin-width: 36px;
          --ps-pin-height: 46px;
          --ps-pin-selected-scale: 1.1;
        }

        @media (max-width: 700px) {
          .ps-map-parking-pin {
            --ps-pin-width: 29px;
            --ps-pin-height: 37px;
            --ps-pin-selected-scale: 1.08;
          }

          .ps-map-parking-pin-letter {
            font-size: 15px;
          }
        }
      `}</style>
      <GoogleMap
        mapContainerStyle={{ width: "100%", height: "100%" }}
        center={initialCenter.current}
        zoom={13}
        onLoad={setMap}
        onIdle={() => {
          const center = map?.getCenter?.();
          if (center) onSearchCenterChange?.({ lat: center.lat(), lng: center.lng() });
        }}
        onClick={() => onSelect(null)}
        options={{
          styles: MAP_STYLE,
          disableDefaultUI: true,
          zoomControl: true,
          ...(withCoords.length === 0 && window.google?.maps?.ControlPosition ? { zoomControlOptions: { position: window.google.maps.ControlPosition.RIGHT_TOP } } : {}),
          clickableIcons: false,
        }}
      >
        {userLoc && (
          <OverlayView position={{ lat: userLoc.lat, lng: userLoc.lng }} mapPaneName={OverlayView.OVERLAY_MOUSE_TARGET}>
            <div title="You are here" style={{ width: 16, height: 16, borderRadius: "50%", background: C.hazard, border: "3px solid #fff", boxShadow: "0 2px 8px rgba(0,0,0,0.3)", transform: "translate(-50%,-50%)" }} />
          </OverlayView>
        )}

        {withCoords.map(l => {
          const on = activeSelected?.id === l.id;
          return (
            <OverlayView key={l.id} position={{ lat: l.lat, lng: l.lng }} mapPaneName={OverlayView.OVERLAY_MOUSE_TARGET}>
              <ParkingMapPin listing={l} selected={on} onSelect={onSelect} onViewListing={onViewListing} onPreviewRoute={onPreviewRoute} demoMode={demoMode} />
            </OverlayView>
          );
        })}
      </GoogleMap>
      {activeSelected && (
        <div className="ps-mobile-map-listing-preview" role="dialog" aria-label={`${demoMode ? "Demo preview" : "Preview"} of ${activeSelected.title || "parking spot"}`}>
          <button
            type="button"
            className="ps-mobile-map-listing-close"
            aria-label={demoMode ? "Close example preview" : "Close parking preview"}
            onClick={() => onSelect(null)}
          >
            ×
          </button>
          <div className="ps-mobile-map-listing-summary">
            <div className="ps-mobile-map-listing-thumb">{demoMode ? <img src={activeSelected.img} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <ListingThumb listing={activeSelected} fontSize={28} />}</div>
            <div className="ps-mobile-map-listing-copy">
              <strong>{activeSelected.title || "Parking spot"}</strong>
              <span>{demoMode ? "Illustrative location — unavailable to book" : activeSelected.address}</span>
              <div>
                <b>{money(displayListingRate(activeSelected).amount)}<small>/{displayListingRate(activeSelected).suffix}</small></b>
                <span>{demoMode ? "Demo · illustrative pricing" : <>★ {activeSelected.rating || "New"}{activeSelected.reviewCount ? ` (${activeSelected.reviewCount})` : ""}</>}</span>
              </div>
              {!demoMode && activeSelected.searchPeriod && <p className="ps-search-quote-note">{activeSelected.searchPricingError || `Selected dates · ${activeSelected.timeZone || activeSelected.time_zone} local time`}</p>}
              {!demoMode && activeSelected.walkLabel && <WalkingTimeLabel label={activeSelected.walkLabel} className="ps-mobile-map-walk-time" />}
            </div>
          </div>
          <div className="ps-mobile-map-listing-actions" style={demoMode ? { gridTemplateColumns: "1fr" } : undefined}>
            {!demoMode && <button type="button" onClick={() => onPreviewRoute(activeSelected)}>↗ Preview route</button>}
            <button type="button" onClick={() => onViewListing(activeSelected)}>{demoMode ? "View example" : "View parking"}</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Messaging Panel ──────────────────────────────────────────────────────────
function MessagingPanel({ listing, onClose, user }) {
  const numericId = String(listing.id).startsWith("db-") ? Number(String(listing.id).slice(3)) : null;
  const isRealListing = numericId !== null;
  const bookingId = listing.bookingId || null;

  const [threads, setThreads] = useState(INITIAL_THREADS);
  const [dbMsgs, setDbMsgs] = useState([]);
  const [input, setInput] = useState("");
  const [messageError, setMessageError] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);
  const conversation = useRef(null);
  const demoTimers = useRef(new Set());
  const conversationKey = messageConversationKey(user?.id, listing);
  const msgs = isRealListing ? dbMsgs : (threads[listing.id] || []);
  const otherParty = listing.host || listing.driver || "MyParkShare user";
  const canSend = Boolean(input.trim() && !sending && (!isRealListing || user));

  const fmtTime = (iso) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

  useEffect(() => {
    setDbMsgs([]);
    setInput("");
    setMessageError("");
    setSending(false);
    const controller = isRealListing ? createMessageConversation({
      client: supabase, userId: user?.id, listingId: numericId, bookingId,
      participantId: listing.participantId || null,
      onMessages: rows => setDbMsgs(rows.map(row => ({id: row.id, from: row.sender_id === user.id ? "me" : "host", text: row.text, ts: fmtTime(row.created_at)}))),
      onError: setMessageError, onSending: setSending,
    }) : null;
    conversation.current = controller;
    controller?.load();
    return () => {
      controller?.dispose();
      if (conversation.current === controller) conversation.current = null;
      for (const timer of demoTimers.current) clearTimeout(timer);
      demoTimers.current.clear();
    };
  }, [conversationKey]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs.length]);

  const send = async () => {
    if (!canSend || conversation.current?.sending) return;
    const text = input.trim();
    if (isRealListing) {
      const controller = conversation.current;
      if (!controller) return;
      setInput("");
      const result = await controller.send(text);
      if (conversation.current === controller && result.retryText) setInput(current => current || result.retryText);
      return;
    }
    setInput("");

    // Demo listings aren't backed by real hosts, so keep the local
    // simulated conversation (with an automatic reply) for those.
    const msg = { id: Date.now(), from: "me", text, ts: "Just now" };
    setThreads(t => ({ ...t, [listing.id]: [...(t[listing.id] || []), msg] }));
    const replies = ["Thanks for reaching out!", "Sure thing!", "Great, see you then 🙂", "The spot will be ready for you."];
    const timer = setTimeout(() => {
      demoTimers.current.delete(timer);
      setThreads(t => ({ ...t, [listing.id]: [...(t[listing.id] || []), { id: Date.now() + 1, from: "host", text: replies[Math.floor(Math.random() * replies.length)], ts: "Just now" }] }));
    }, 1400);
    demoTimers.current.add(timer);
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(27,42,59,0.5)", display: "flex", alignItems: "flex-end", justifyContent: "center", zIndex: 2000, fontFamily: "'Poppins', sans-serif" }}>
      <div role="dialog" aria-modal="true" aria-label={`Message ${otherParty}`} style={{ background: C.white, width: "100%", maxWidth: 500, borderRadius: "16px 16px 0 0", display: "flex", flexDirection: "column", maxHeight: "80vh", minHeight: 380, boxShadow: "0 -8px 40px rgba(0,0,0,0.18)" }}>
        <div style={{ padding: "16px 20px", borderBottom: "1px solid "+C.concrete, display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: "50%", background: C.navy, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>{listing.hostImg}</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, color: C.navy, fontSize: 14 }}>{otherParty}</div>
            <div style={{ fontSize: 11, color: C.muted }}>{listing.partyRole || "Host"} · {listing.title}</div>
          </div>
          <button onClick={onClose} style={{ background: C.concrete, border: "none", borderRadius: "50%", width: 30, height: 30, cursor: "pointer", fontSize: 16, color: C.muted }}>×</button>
        </div>
        <div style={{ flex: 1, overflowY: "auto", padding: "16px 20px", display: "flex", flexDirection: "column", gap: 10 }}>
          {msgs.length === 0 && <div style={{ textAlign: "center", color: C.muted, fontSize: 13, marginTop: 24 }}>{isRealListing && !user ? "Sign in to view this conversation." : `No messages yet. Say hi to ${otherParty}!`}</div>}
          {msgs.map(m => (
            <div key={m.id} style={{ display: "flex", flexDirection: "column", alignItems: m.from === "me" ? "flex-end" : "flex-start" }}>
              <div style={{ background: m.from === "me" ? C.navy : C.warmWhite, color: m.from === "me" ? C.white : C.navy, padding: "9px 14px", borderRadius: m.from === "me" ? "16px 16px 4px 16px" : "16px 16px 16px 4px", fontSize: 13, maxWidth: "75%", lineHeight: 1.45 }}>{m.text}</div>
              <div style={{ fontSize: 10, color: C.muted, marginTop: 3 }}>{m.ts}</div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
        {messageError && <div role="alert" style={{ color: C.red, background: C.redLight, padding: "8px 16px", fontSize: 11 }}>{messageError}</div>}
        <div style={{ padding: "12px 16px", borderTop: "1px solid "+C.concrete, display: "flex", gap: 8 }}>
          <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === "Enter" && send()} placeholder={"Message "+otherParty+"…"}
            style={{ flex: 1, border: "1px solid "+C.concrete, borderRadius: 24, padding: "10px 16px", fontSize: 13, outline: "none", fontFamily: "'Poppins', sans-serif", color: C.navy }} />
          <button onClick={send} disabled={!canSend} style={{ background: canSend ? C.navy : C.concrete, color: canSend ? C.white : C.muted, border: "none", borderRadius: "50%", width: 42, height: 42, cursor: canSend ? "pointer" : "default", fontSize: 18, flexShrink: 0 }}>{sending ? "…" : "↑"}</button>
        </div>
      </div>
    </div>
  );
}

// ─── Payment Flow ─────────────────────────────────────────────────────────────
function bookingCheckoutKey({ listing, hours, chosenSpot, date, startHour, endHour, selectedEvent, user, selectedVehicleId, guest = null }) {
  const vehicle = guest ? guestVehiclePreview(guest.vehicle) : getBookableVehicles(user || {}).find(item => item.id === selectedVehicleId);
  return JSON.stringify([user?.id || null, listing.id, listing.title, listing.price, listing.pricingTariff || listing.pricing_tariff, hours, chosenSpot ?? null,
    date instanceof Date ? localCalendarDate(date) : null, startHour ?? null, endHour ?? null,
    selectedVehicleId || null, vehicle ? [vehicle.vehicleType, vehicle.vehicleMake, vehicle.vehicleModel, vehicle.vehicleColour, vehicle.licensePlate] : null,
    selectedEvent?.id ?? null, guest ? [guest.email,guest.acceptTerms,guest.name || null] : null]);
}

function PaymentModal({ listing, hours, pricingQuote, chosenSpot, date, startHour, endHour, selectedEvent, onClose, onSuccess, user, selectedVehicleId, onVehicleChange, availableData = null, guest = null }) {
  const [step, setStep] = useState(1); // 1=summary, 2=card, 3=processing, 4=done
  const [card, setCard] = useState({ number: "", expiry: "", cvv: "", name: "" });
  const [errors, setErrors] = useState({});
  const [stripeError, setStripeError] = useState("");
  const [redirecting, setRedirecting] = useState(false);
  const [legalAccepted, setLegalAccepted] = useState(false);
  const checkoutModalActive = useRef(false);
  const checkoutAttempt = useRef(null);
  const checkoutKey = bookingCheckoutKey({ listing, hours, chosenSpot, date, startHour, endHour, selectedEvent, user, selectedVehicleId, guest });
  const checkoutOwner = useRef({ key: checkoutKey, active: true });
  if (checkoutOwner.current.key !== checkoutKey) {
    checkoutOwner.current.active = false;
    if (checkoutAttempt.current) checkoutAttempt.current.active = false;
    checkoutAttempt.current = null;
    checkoutOwner.current = { key: checkoutKey, active: true };
  }
  const owner = checkoutOwner.current;
  const canAct = () => checkoutModalActive.current && owner.active && checkoutOwner.current === owner;
  useEffect(() => {
    owner.active = true;
    checkoutModalActive.current = true;
    setRedirecting(false); setStripeError("");
    setLegalAccepted(false);
    return () => {
      owner.active = false;
      checkoutModalActive.current = false;
      if (checkoutAttempt.current?.owner === owner) { checkoutAttempt.current.active = false; checkoutAttempt.current = null; }
    };
  }, [checkoutKey]);
  const closeCheckout = () => {
    if (!canAct()) return;
    owner.active = false;
    checkoutModalActive.current = false;
    if (checkoutAttempt.current) checkoutAttempt.current.active = false;
    checkoutAttempt.current = null;
    onClose();
  };
  const bookableVehicles = guest ? [guestVehiclePreview(guest.vehicle)].filter(Boolean) : getBookableVehicles(user || {});
  const selectedVehicle = bookableVehicles.find(vehicle => vehicle.id === selectedVehicleId) || null;
  const [changeVehicleOpen, setChangeVehicleOpen] = useState(false);
  const spotLabel = (i) => String.fromCharCode(65 + i);

  const numericId = String(listing.id).startsWith("db-") ? Number(String(listing.id).slice(3)) : null;
  const isRealListing = numericId !== null;

// Use the exact integer-cent calculation used by create-checkout-session.
  // No floating-point/whole-dollar rounding drift between preview and Stripe.
  const { subtotalCents, serviceFeeCents, totalCents } = pricingQuote || calculateBookingAmounts(listing.price, hours);
  const subtotal = subtotalCents / 100;
  const serviceFee = serviceFeeCents / 100;
  const total = totalCents / 100;
  const cancellationPolicyVersion = date ? newScheduledCancellationPolicy(hours) : SHORT_STAY_CANCELLATION_POLICY;
  const dateLabel = pricingQuote && date ? new Intl.DateTimeFormat('en-CA',{timeZone:pricingQuote.timeZone,dateStyle:'medium',timeStyle:'short'}).format(new Date(pricingQuote.startsAt))+' – '+new Intl.DateTimeFormat('en-CA',{timeZone:pricingQuote.timeZone,dateStyle:'medium',timeStyle:'short'}).format(new Date(pricingQuote.endsAt)) : date ? date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" }) : null;
  const timeLabel = !pricingQuote && (typeof startHour === "number" && typeof endHour === "number") ? formatHour(startHour) + " – " + formatHour(endHour) : null;
  const propertyTimeZoneLabel = listing.timeZone
    ? `Times use ${listing.timeZone} local time.`
    : "Listing time zone unavailable.";

  const payWithStripe = async () => {
    if (!checkoutModalActive.current) return;
    if (!canAct() || checkoutAttempt.current?.busy) return;
    setStripeError("");

    if (!user && !guest) {
      setStripeError("Please sign in before booking.");
      return;
    }

    if (!isRealListing || !validId(numericId)) {
      setStripeError("This parking listing is not available for Stripe checkout.");
      return;
    }

    if (!selectedVehicle) {
      setStripeError("Add or complete your vehicle in Choose your spot before booking.");
      return;
    }
    if (LEGAL_ACCEPTANCE_QA && !legalAccepted) {
      setStripeError('Review and accept the booking policies before continuing.');
      return;
    }

    const attempt = { owner, active: true, busy: true };
    checkoutAttempt.current = attempt;
    const current = () => canAct() && attempt.active && checkoutAttempt.current === attempt;
    const accountId = user?.id || null;
    let redirected = false;
    setRedirecting(true);

    try {
      // Capture the original selection before waiting for authentication.
      const body = JSON.stringify({
        listingId: numericId, hours, total, listingTitle: listing.title,
        expectedTariff:pricingQuote?.tariff, expectedTotalCents:totalCents,
        expectedCancellationPolicyVersion: cancellationPolicyVersion,
        spotLabel: chosenSpot !== null && chosenSpot !== undefined ? spotLabel(chosenSpot) : undefined,
        bookingDate: date instanceof Date ? localCalendarDate(date) : undefined,
        startHour, endHour, vehicleId: selectedVehicle.id, eventId: selectedEvent?.id || undefined,
        ...(guest ? {guest:{...guest,...(LEGAL_ACCEPTANCE_QA ? {acceptTerms:legalAccepted,releaseId:LEGAL_DRAFT_VERSION} : {})}}
          : LEGAL_ACCEPTANCE_QA ? {legalAcceptance:legalAcceptancePayload(legalAccepted)} : {}),
      });
      let authorization;
      if (!guest) {
      let { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (!current()) return;
      let session = sessionData?.session;
      if (session?.user?.id && session.user.id !== accountId) throw new Error("Your account changed. Reopen the booking after signing in.");
      if (sessionError || !session?.access_token) {
        const { data: refreshedData, error: refreshError } = await supabase.auth.refreshSession();
        if (!current()) return;
        if (refreshError) throw refreshError;
        session = refreshedData?.session;
      }
      if (!session?.access_token || session.user?.id !== accountId) throw new Error("Your account changed or session expired. Please sign in again.");
      authorization = `Bearer ${session.access_token}`;
      }

      // A sent request may create a hold; never replay it automatically.
      const res = await fetch("/api/create-checkout-session", {
        method: "POST", cache: "no-store",
        credentials:'same-origin',
        headers: { "Content-Type": "application/json", ...(authorization ? {Authorization:authorization} : {}) },
        body,
      });
      if (!current()) return;
      const data = await res.json().catch(() => ({}));
      if (!current()) return;
      if (res.status === 401) throw new Error(guest ? "Your guest checkout expired. Close this window and review the booking again." : "Your session is invalid or expired. Please sign out and sign in again.");
      if (!res.ok) throw new Error(data?.error || "Couldn't start Stripe checkout. Please try again.");
      if (typeof data?.url !== "string" || !data.url) throw new Error("Stripe checkout did not return a payment link.");

      if (!guest) {
      const { data: latestData, error: latestError } = await supabase.auth.getSession();
      if (!current()) return;
      if (latestError || !latestData?.session?.access_token || latestData.session.user?.id !== accountId) throw new Error("Your account changed. Reopen the booking after signing in.");
      }
      if (!checkoutModalActive.current) return;
      window.location.assign(data.url); // hand off to Stripe's hosted checkout page
      redirected = true;
    } catch (err) {
      if (current()) setStripeError(err?.message || "Couldn't start Stripe checkout. Check My Bookings and Transactions before trying again.");
    } finally {
      if (!redirected) attempt.busy = false;
      if (current() && !redirected) setRedirecting(false);
    }
  };

  const fmtCard = (v) => v.replace(/\D/g, "").slice(0, 16).replace(/(.{4})/g, "$1 ").trim();
  const fmtExp = (v) => { const d = v.replace(/\D/g, "").slice(0, 4); return d.length > 2 ? d.slice(0, 2) + "/" + d.slice(2) : d; };

  const validate = () => {
    const e = {};
    if (card.number.replace(/\s/g, "").length < 16) e.number = "Enter a valid 16-digit card number";
    if (card.expiry.length < 5) e.expiry = "Enter expiry as MM/YY";
    if (card.cvv.length < 3) e.cvv = "Enter 3-digit CVV";
    if (!card.name.trim()) e.name = "Enter the name on your card";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const pay = () => {
    if (!validate()) return;
    setStep(3);
    setTimeout(() => setStep(4), 2000);
  };

  const inputS = (err) => ({
    width: "100%", border: "1.5px solid "+(err?C.red:C.concrete), borderRadius: 8,
    padding: "10px 14px", fontSize: 14, color: C.navy, outline: "none", boxSizing: "border-box",
    fontFamily: "'Poppins', sans-serif", background: err ? C.redLight : C.white,
  });
  const labelS = { fontSize: 12, color: C.muted, fontWeight: 600, display: "block", marginBottom: 5 };

  if (step === 4) return (
    <Modal title="Payment successful" onClose={() => { onClose(); onSuccess(); }}>
      <div style={{ textAlign: "center", padding: "10px 0 20px" }}>
        <img
          src="/parker-v3/web/768px/ParkShare_Parker_30_Success_Celebration-768.webp"
          srcSet="/parker-v3/web/480px/ParkShare_Parker_30_Success_Celebration-480.webp 480w, /parker-v3/web/768px/ParkShare_Parker_30_Success_Celebration-768.webp 768w, /parker-v3/web/1122px/ParkShare_Parker_30_Success_Celebration-1122.webp 1122w"
          sizes="110px"
          alt="Parker celebrating a successful booking"
          style={{ height: 110, width: "auto", marginBottom: 6 }}
          loading="eager"
          decoding="async"
        />
        <h3 style={{ fontFamily: "'Poppins', sans-serif", color: C.navy, fontSize: 22, marginBottom: 8 }}>You're booked!</h3>
        <p style={{ color: C.muted, fontSize: 14, marginBottom: 6 }}>
          <strong>{listing.title}</strong> · {hours} hr{hours > 1 ? "s" : ""}{chosenSpot !== null && chosenSpot !== undefined ? " · Spot " + spotLabel(chosenSpot) : ""}
        </p>
        <p style={{ color: C.amber, fontWeight: 800, fontSize: 20, marginBottom: 20 }}>{money(total)} charged</p>
        <div style={{ background: C.mossLight, border: "1px solid "+C.moss, borderRadius: 10, padding: "12px 16px", color: C.moss, fontSize: 13, fontWeight: 600, marginBottom: 24 }}>
          📍 {listing.address}
        </div>
        <Btn onClick={() => { onClose(); onSuccess(); }} full>Back to listings</Btn>
      </div>
    </Modal>
  );

  if (step === 3) return (
    <Modal title="Processing payment…" onClose={() => {}}>
      <div style={{ textAlign: "center", padding: "30px 0" }}>
        <div style={{ fontSize: 48, marginBottom: 16, animation: "spin 1s linear infinite" }}>⏳</div>
        <p style={{ color: C.muted }}>Securing your spot…</p>
      </div>
    </Modal>
  );

  return (
    <Modal title={step === 1 ? "Review & pay" : "Payment details"} onClose={closeCheckout}>
      {step === 1 && (
        <div>
          {/* Booking summary */}
          <div style={{ background: C.warmWhite, border: "1px solid "+C.concrete, borderRadius: 10, padding: 16, marginBottom: 20 }}>
            <div style={{ fontWeight: 700, color: C.navy, marginBottom: 10 }}>Booking summary</div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
              <div style={{ width: 40, height: 40, borderRadius: 8, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><ListingThumb listing={listing} fontSize={32} /></div>
              <div>
                <div style={{ fontWeight: 600, color: C.navy, fontSize: 14 }}>{listing.title}</div>
                <div style={{ fontSize: 12, color: C.muted }}>📍 {listing.address}</div>
              </div>
            </div>

            {(dateLabel || timeLabel) && (
              <div style={{ background: C.mossLight, borderRadius: 8, padding: "8px 12px", marginBottom: 14, fontSize: 13, color: C.moss, fontWeight: 700 }}>
                {dateLabel && <div>📅 {dateLabel}</div>}
                {timeLabel && <div style={{ marginTop: 2 }}>🕐 {timeLabel} ({hours} hr{hours > 1 ? "s" : ""})</div>}
              </div>
            )}
            <p role="note" style={{ fontSize: 12, color: C.navy, margin: "0 0 14px" }}>{propertyTimeZoneLabel}</p>
            {date && <p role="note" style={{fontSize:12,color:C.navy,lineHeight:1.6}}>{scheduledCancellationText(cancellationPolicyVersion)}</p>}
            {!date && <p role="note" style={{ fontSize: 13, color: C.navy, lineHeight: 1.6 }}>Book Now starts immediately after payment and cannot be cancelled in the app. Contact MyParkShare support to request a refund review.</p>}
            {selectedEvent && <EventDestinationSummary event={selectedEvent} booking />}
            {[
              ...(pricingQuote ? pricingQuote.breakdown.map(line=>[pricingLineLabel(line),money(line.amountCents/100)]) : [[money(listing.price)+"/hr × "+hours+" hr"+(hours>1?"s":""), money(subtotal)]]),
              ["Service fee (15%)", money(serviceFee)],
            ].map(([label, val]) => (
              <div key={label} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: C.muted, marginBottom: 6 }}>
                <span>{label}</span><span>{val}</span>
              </div>
            ))}
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 800, fontSize: 16, color: C.navy, borderTop: "1px solid "+C.concrete, paddingTop: 10, marginTop: 6 }}>
              <span>Total</span><span style={{ color: C.amber }}>{money(total)}</span>
            </div>
          </div>

          <div className="ps-booking-vehicle-picker ps-booking-vehicle-summary">
            <div className="ps-booking-vehicle-picker-label" id="booking-vehicle-label">Vehicle you are parking</div>
            {selectedVehicle ? (
              <>
                <div className="ps-spot-selected-vehicle">
                  <VehicleBadge vehicle={selectedVehicle} compact />
                  <span>
                    <strong>{selectedVehicle.label}</strong>
                    <small>{formatVehicleVisualSummary(selectedVehicle)}</small>
                    <em>{selectedVehicle.licensePlate}</em>
                  </span>
                  <span className="ps-spot-vehicle-check" aria-hidden="true">✓</span>
                </div>
                {!guest && <button type="button" className="ps-spot-change-vehicle" aria-expanded={changeVehicleOpen}
                  aria-controls="payment-vehicle-choices" disabled={redirecting} onClick={() => { if (canAct() && !checkoutAttempt.current?.busy) setChangeVehicleOpen(open => !open); }}>
                  {changeVehicleOpen ? "Hide vehicles" : "Switch vehicle"} <span aria-hidden="true">{changeVehicleOpen ? "▴" : "▾"}</span>
                </button>}
                {changeVehicleOpen && (
                  <div id="payment-vehicle-choices" className="ps-booking-vehicle-options ps-spot-vehicle-dropdown" role="radiogroup" aria-labelledby="booking-vehicle-label">
                    {bookableVehicles.map(vehicle => {
                      const isSelected = vehicle.id === selectedVehicleId;
                      return (
                        <button type="button" key={vehicle.id} className={isSelected ? "is-selected" : ""} role="radio"
                          aria-checked={isSelected} disabled={redirecting} onClick={() => { if (!canAct() || checkoutAttempt.current?.busy) return; onVehicleChange(vehicle.id); setChangeVehicleOpen(false); }}>
                          <VehicleBadge vehicle={vehicle} compact />
                          <span><strong>{vehicle.label}</strong><small>{formatVehicleVisualSummary(vehicle)}</small><em>{vehicle.licensePlate}</em></span>
                          <i aria-hidden="true">{isSelected ? "✓" : ""}</i>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            ) : <div className="ps-booking-vehicle-missing" role="alert">Choose a saved vehicle in the parking spot selector before paying.</div>}
          </div>
          {chosenSpot !== null && chosenSpot !== undefined && (
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontWeight: 700, color: C.navy, marginBottom: 10 }}>Your parking spot — live vehicle preview</div>
              <div>
                <SpotPicker availableCount={listing.spaces} chosen={chosenSpot} onChoose={() => {}} spotStates={getListingSpotLayout(listing).map(spot => spot.forRent)} availableData={availableData} isRealListing={isRealListing} vehicle={selectedVehicle} />
                <div style={{ fontWeight: 800, fontSize: 20, color: C.navy, marginTop: 10 }}>Spot {spotLabel(chosenSpot)} · Your spot</div>
              </div>
            </div>
          )}
          {stripeError && <div role="alert" style={{ color: C.red, fontSize: 12, marginBottom: 10, textAlign: "center" }}>{stripeError}</div>}
          {guest && <p role="note" style={{fontSize:13,color:C.navy}}>Guest booking · confirmation and a secure management link will be emailed to {guest.email}. No account is created.</p>}
          {LEGAL_ACCEPTANCE_QA && <LegalAgreement checked={legalAccepted} onChange={setLegalAccepted} disabled={redirecting} id="payment-policy-acceptance" />}
          {isRealListing ? (
            <>
              <Btn onClick={payWithStripe} full disabled={redirecting || !selectedVehicle || LEGAL_ACCEPTANCE_QA && !legalAccepted}>
                {redirecting ? "Redirecting to secure checkout…" : "Pay with Stripe →"}
              </Btn>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, fontSize: 11, color: C.muted, marginTop: 10 }}>
                🔒 You'll enter your card on Stripe's secure checkout page
              </div>
            </>
          ) : (
            <Btn onClick={() => setStep(2)} full disabled={!selectedVehicle}>Continue to payment →</Btn>
          )}
        </div>
      )}

      {step === 2 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ background: C.warmWhite, borderRadius: 10, padding: "10px 14px", fontSize: 13, color: C.muted, display: "flex", justifyContent: "space-between" }}>
            <span>Total due</span><span style={{ fontWeight: 800, color: C.amber, fontSize: 16 }}>{money(total)}</span>
          </div>

          <div>
            <label style={labelS}>Name on card</label>
            <input style={inputS(errors.name)} placeholder="Jane Smith" value={card.name} onChange={e => setCard(c => ({ ...c, name: e.target.value }))} />
            {errors.name && <div style={{ color: C.red, fontSize: 11, marginTop: 3 }}>{errors.name}</div>}
          </div>

          <div>
            <label style={labelS}>Card number</label>
            <input style={inputS(errors.number)} placeholder="1234 5678 9012 3456" value={card.number}
              onChange={e => setCard(c => ({ ...c, number: fmtCard(e.target.value) }))} maxLength={19} />
            {errors.number && <div style={{ color: C.red, fontSize: 11, marginTop: 3 }}>{errors.number}</div>}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div>
              <label style={labelS}>Expiry</label>
              <input style={inputS(errors.expiry)} placeholder="MM/YY" value={card.expiry}
                onChange={e => setCard(c => ({ ...c, expiry: fmtExp(e.target.value) }))} maxLength={5} />
              {errors.expiry && <div style={{ color: C.red, fontSize: 11, marginTop: 3 }}>{errors.expiry}</div>}
            </div>
            <div>
              <label style={labelS}>CVV</label>
              <input style={inputS(errors.cvv)} placeholder="123" value={card.cvv}
                onChange={e => setCard(c => ({ ...c, cvv: e.target.value.replace(/\D/g, "").slice(0, 3) }))} maxLength={3} />
              {errors.cvv && <div style={{ color: C.red, fontSize: 11, marginTop: 3 }}>{errors.cvv}</div>}
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: C.muted, marginBottom: 4 }}>
            🔒 Payments are secure and encrypted
          </div>

          <div style={{ display: "flex", gap: 10 }}>
            <Btn variant="pill" onClick={() => setStep(1)}>← Back</Btn>
            <Btn variant="amber" onClick={pay} full>Pay {money(total)}</Btn>
          </div>
        </div>
      )}
    </Modal>
  );
}

// ─── Reviews Section ──────────────────────────────────────────────────────────
function useReviewSubmission(user, listingId, scope, onSubmitted, initiallyOpen = false) {
  const accountId = user?.id || null;
  const key = JSON.stringify([accountId, listingId, scope]);
  const fresh = () => ({ key, token: { active: true, pending: false, complete: false },
    draft: { rating: 5, text: "" }, formOpen: initiallyOpen, submitting: false, error: "", submitted: false });
  const [state, setState] = useState(fresh);
  let current = state;
  if (state.key !== key) {
    state.token.active = false;
    current = fresh();
    setState(current);
  }
  const latest = useRef(current);
  latest.current = current;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    // React StrictMode replays setup after cleanup with the same hook state.
    // Use a new token so disposed callbacks stay invalid on that replay.
    if (!latest.current.token.active) {
      const next = { ...latest.current, token: { active: true, pending: false, complete: latest.current.token.complete }, submitting: false };
      latest.current = next;
      setState(next);
    }
    return () => { mounted.current = false; latest.current.token.active = false; };
  }, []);
  const token = current.token;
  const isCurrent = () => mounted.current && token.active && latest.current.token === token;
  const patch = changes => {
    if (!isCurrent()) return;
    latest.current = { ...latest.current, ...changes };
    setState(latest.current);
  };
  const open = () => {
    if (!isCurrent() || token.pending || token.complete) return;
    patch({ formOpen: true, error: "" });
  };
  const cancel = () => {
    if (!isCurrent()) return false;
    token.active = false;
    const next = { ...fresh(), formOpen: false };
    latest.current = next;
    setState(next);
    return true;
  };
  const change = changes => {
    if (isCurrent() && !token.pending && !token.complete) patch({ draft: { ...latest.current.draft, ...changes }, error: "" });
  };
  const submit = async () => {
    if (!isCurrent() || !latest.current.formOpen || token.pending || token.complete) return;
    const draft = latest.current.draft;
    const payload = { listingId, rating: Number(draft.rating), text: draft.text.trim() };
    if (!payload.text) return;
    if (!Number.isInteger(payload.rating) || payload.rating < 1 || payload.rating > 5 || payload.text.length < 2 || payload.text.length > 1500) {
      patch({ error: "Choose 1–5 stars and write a review of 2–1500 characters." });
      return;
    }
    token.pending = true;
    patch({ submitting: true, error: "" });
    try {
      // Only explicit demo listings use session-local reviews.
      if (listingId !== null) {
        if (!validId(listingId) || !accountId) throw new Error("Please sign in to leave a review.");
        const { data, error } = await supabase.auth.getSession();
        if (!isCurrent()) return;
        const session = data?.session;
        if (error || !session?.access_token || session.user?.id !== accountId) {
          throw new Error("Your account changed or expired. Sign in and reopen the review.");
        }
        const response = await fetch("/api/reviews", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify(payload),
        });
        if (!isCurrent()) return;
        const result = await response.json().catch(() => ({}));
        if (!isCurrent()) return;
        if (!response.ok) throw new Error(result.error || "Couldn't confirm your review. Refresh the reviews before trying again.");
        if (!validId(result.review?.id) || Number(result.review.listing_id) !== listingId || Number(result.review.rating) !== payload.rating) {
          throw new Error("Couldn't confirm your review. Refresh the reviews before trying again.");
        }
      }
      if (!isCurrent()) return;
      token.complete = true;
      patch({ submitted: true, formOpen: false });
      onSubmitted?.(payload);
    } catch (error) {
      if (isCurrent()) patch({ error: error?.message || "Couldn't confirm your review. Refresh the reviews before trying again." });
    } finally {
      token.pending = false;
      if (isCurrent()) patch({ submitting: false });
    }
  };
  return { ...current, open, cancel, change, submit };
}

function ReviewsSection({ listing, onSubmitReview, user }) {
  const reviewTextId = useId();
  const accountId = user?.id || null;
  const numericId = String(listing.id).startsWith("db-") ? Number(String(listing.id).slice(3)) : null;
  const isRealListing = numericId !== null;

  const [reviewRows, setReviewRows] = useState(() => ({ listingId: listing.id, accountId, revision:0, status:isRealListing ? "loading" : "loaded", rows: REVIEWS_DATA[listing.id] || [] }));
  const [reviewReload, setReviewReload] = useState(0);
  const reviewState = reviewRows.listingId === listing.id && reviewRows.accountId === accountId && reviewRows.revision === reviewReload
    ? reviewRows : {status:isRealListing ? "loading" : "loaded",rows:REVIEWS_DATA[listing.id] || []};
  const localReviews = reviewState.rows;
  const reviewReadContext = useRef(null);
  const { draft, formOpen: showForm, submitted, error: submitError, submitting, open, cancel, change, submit } =
    useReviewSubmission(user, numericId, listing.id, payload => {
      if (isRealListing) setReviewReload(value => value + 1);
      else setReviewRows(current => ({ listingId: listing.id, accountId, revision:reviewReload, status:"loaded", rows: [
        { id: Date.now(), user: "You", rating: payload.rating, date: "Just now", text: payload.text },
        ...(current.listingId === listing.id ? current.rows : REVIEWS_DATA[listing.id] || []),
      ] }));
      onSubmitReview?.();
    });

  useEffect(() => {
    if (!isRealListing) return;
    const context = {active:true,listingId:listing.id,accountId,revision:reviewReload,retrying:false};
    reviewReadContext.current = context;
    const controller = new AbortController();
    setReviewRows({listingId:listing.id,accountId,revision:reviewReload,status:"loading",rows:[]});
    (async () => {
      try {
        let headers = {};
        if (accountId) {
          const {data, error} = await supabase.auth.getSession();
          if (!context.active) return;
          if (error || data?.session?.user?.id !== accountId || !data.session.access_token) throw new Error("Session changed");
          headers.Authorization = `Bearer ${data.session.access_token}`;
        }
        const endpoint = accountId ? "/api/listing-reviews" : "/api/public-reviews";
        const response = await fetch(endpoint + "?listingId=" + numericId, { headers, signal: controller.signal, cache:"no-store" });
        if (!response.ok) throw new Error("Reviews unavailable");
        const { reviews, textAvailable = false } = await response.json();
        if (!context.active) return;
        if (accountId) {
          const {data, error} = await supabase.auth.getSession();
          if (!context.active) return;
          if (error || data?.session?.user?.id !== accountId) throw new Error("Session changed");
        }
        if (!Array.isArray(reviews) || reviews.length > 100 || !reviews.every(row => row && !Array.isArray(row) && Number.isInteger(row.rating) && row.rating >= 1 && row.rating <= 5 && ["user","date","text"].every(key => row[key] == null || typeof row[key] === "string"))) throw new Error("Reviews unavailable");
        setReviewRows({ listingId: listing.id, accountId, revision:reviewReload, status:"loaded", textAvailable, rows: reviews.map((row, index) => ({
          id: numericId + "-" + index, user: row.user || "MyParkShare driver",
          rating: row.rating, date: row.date || "", text: accountId && textAvailable === true ? row.text || "" : "",
        })) });
      } catch {
        if (context.active) setReviewRows({listingId:listing.id,accountId,revision:reviewReload,status:"error",rows:[]});
      }
    })();
    return () => { context.active = false; controller.abort(); };
  }, [listing.id, reviewReload, accountId]);

  const retryContext = reviewReadContext.current;
  const retryReviews = () => {
    if (reviewState.status !== "error" || !retryContext?.active || retryContext.retrying || reviewReadContext.current !== retryContext) return;
    retryContext.retrying = true;
    setReviewReload(value => value + 1);
  };

  const avgRating = localReviews.length
    ? (localReviews.reduce((s, r) => s + r.rating, 0) / localReviews.length).toFixed(1)
    : listing.rating;

  return (
    <div style={{ marginTop: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
        <div>
          <span style={{ fontWeight: 700, color: C.navy, fontSize: 16 }}>Reviews</span>
          {reviewState.status === "loaded" && <>
            {(!isRealListing || localReviews.length > 0) && <span style={{ fontSize: 13, color: C.amber, fontWeight: 700, marginLeft: 8 }}>★ {avgRating}</span>}
            <span style={{ fontSize: 12, color: C.muted, marginLeft: 4 }}>({localReviews.length})</span>
          </>}
        </div>
        {!showForm && !submitted && (
          <Btn small variant="outline" onClick={open}>Write a review</Btn>
        )}
      </div>

      {showForm && (
        <div style={{ background: C.warmWhite, border: "1px solid "+C.concrete, borderRadius: 12, padding: 16, marginBottom: 16 }}>
          <div style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 12, color: C.muted, fontWeight: 600, marginBottom: 6 }}>Your rating</div>
            <div role="group" aria-label="Your rating" style={{ display: "flex", gap: 6 }}>
              {[1, 2, 3, 4, 5].map(n => (
                <button key={n} type="button" aria-label={`${n} ${n === 1 ? "star" : "stars"} out of 5`} aria-pressed={draft.rating === n}
                  onClick={() => change({ rating: n })} disabled={submitting}
                  style={{ background: "none", border: "none", fontSize: 24, cursor: "pointer", color: n <= draft.rating ? C.amber : C.concrete, padding: 0 }}>★</button>
              ))}
            </div>
          </div>
          <label htmlFor={reviewTextId} style={{ display: "block", fontSize: 12, color: C.muted, fontWeight: 600, marginBottom: 6 }}>Your review</label>
          <textarea id={reviewTextId}
            value={draft.text}
            onChange={e => change({ text: e.target.value })} disabled={submitting} maxLength={1500}
            placeholder="Share your experience…"
            style={{ width: "100%", border: "1px solid "+C.concrete, borderRadius: 8, padding: "10px 14px", fontSize: 13, resize: "vertical", minHeight: 80, fontFamily: "'Poppins', sans-serif", color: C.navy, outline: "none", boxSizing: "border-box" }}
          />
          {submitError && <div role="alert" style={{ color: C.red, fontSize: 12, marginTop: 8 }}>{submitError}</div>}
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <Btn small variant="ghost" onClick={cancel}>Cancel</Btn>
            <Btn small variant="moss" onClick={submit} disabled={!draft.text.trim() || submitting}>{submitting ? "Submitting…" : "Submit review"}</Btn>
          </div>
        </div>
      )}

      {submitted && (
        <div style={{ background: C.mossLight, border: "1px solid "+C.moss, borderRadius: 10, padding: "10px 14px", fontSize: 13, color: C.moss, fontWeight: 600, marginBottom: 14 }}>
          ✓ Thanks for your review!
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {reviewState.status === "loading" && <div role="status" style={{fontSize:13,color:C.muted}}>Loading reviews…</div>}
        {reviewState.status === "error" && <div role="alert" style={{fontSize:13,color:C.muted}}>
          <p style={{margin:"0 0 8px"}}>Reviews are temporarily unavailable. Please try again.</p>
          <button type="button" onClick={retryReviews} style={{minHeight:44,padding:"8px 14px",border:"1px solid "+C.navy,borderRadius:8,background:C.white,color:C.navy,fontWeight:600,cursor:"pointer"}}>Retry reviews</button>
        </div>}
        {isRealListing && reviewState.status === "loaded" && localReviews.length > 0 && !reviewState.textAvailable && <p style={{fontSize:12,color:C.muted}}>Written reviews are available to the Host and Drivers with a confirmed paid booking, because they may contain private access details.</p>}
        {localReviews.map(r => (
          <div key={r.id} style={{ background: C.white, border: "1px solid "+C.concrete, borderRadius: 10, padding: "14px 16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6 }}>
              <div>
                <span style={{ fontWeight: 700, color: C.navy, fontSize: 13 }}>{r.user}</span>
                <span style={{ fontSize: 11, color: C.muted, marginLeft: 8 }}>{r.date}</span>
              </div>
              <Stars rating={r.rating} size={12} />
            </div>
            {r.text && <p style={{ fontSize: 13, color: C.muted, lineHeight: 1.5, margin: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{r.text}</p>}
          </div>
        ))}
        {reviewState.status === "loaded" && localReviews.length === 0 && <div style={{ fontSize: 13, color: C.muted }}>No reviews yet. Be the first!</div>}
      </div>
    </div>
  );
}

// ─── Listing Detail ────────────────────────────────────────────────────────────
// ─── Renter-facing satellite view ──────────────────────────────────────────────
// Shows the real aerial photo of the driveway. When the host marked spots in
// step 4 of listing, they're drawn here too — tappable when used inside the
// spot picker so renters choose their exact space on the actual property.
function ListingSatelliteView({ lat, lng, spots = [], interactive = false, chosen = null, onChoose, height = 220, chosenColor = C.hazard, vehicle = null, availableData = null, isRealListing = false }) {
  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY,
    libraries: GOOGLE_MAPS_LIBRARIES,
  });

  if (!import.meta.env.VITE_GOOGLE_MAPS_API_KEY || typeof lat !== "number" || typeof lng !== "number" || loadError) return null;
  if (!isLoaded) {
    return <div className="ps-listing-satellite-preview" style={{ width: "100%", height, borderRadius: 12, background: "#F4F1E8", display: "flex", alignItems: "center", justifyContent: "center", color: C.muted, fontSize: 13 }}>Loading satellite photo…</div>;
  }

  return (
    <div className="ps-listing-satellite-preview" style={{ borderRadius: 12, overflow: "hidden", border: "2px solid " + C.navy, background: "#E3DDC9" }}>
      <GoogleMap
        mapContainerStyle={{ width: "100%", height }}
        center={{ lat, lng }}
        zoom={19}
        mapTypeId="satellite"
        options={{ disableDefaultUI: true, zoomControl: false, tilt: 0, clickableIcons: false, gestureHandling: interactive ? "greedy" : "none", draggable: interactive, keyboardShortcuts: false }}
      >
        {spots.length === 0 && (
          <OverlayView position={{ lat, lng }} mapPaneName={OverlayView.OVERLAY_MOUSE_TARGET}>
            <div style={{ transform: "translate(-50%,-100%)", fontSize: 30, filter: "drop-shadow(0 2px 3px rgba(0,0,0,0.5))" }}>📍</div>
          </OverlayView>
        )}
        {spots.map((s, i) => {
          // Label by draw order (same index the host sees in step 4, private spots
          // included) — not a rent-only recount — so "Spot C" means the same
          // physical space to both host and renter.
          const isRent = s.forRent;
          const myLabel = i;
          // A satellite bay follows the same exact-window booking/hold check
          // as the ordinary picker; free total capacity alone is insufficient.
          const canPick = isRent && canChooseListingSpot({
            isRealListing, hostRentable: isRent, availableData,
            label: String.fromCharCode(65 + myLabel),
          });
          const isChosen = canPick && chosen === myLabel;
          return (
            <Rectangle
              key={s.id}
              bounds={s.bounds}
              options={{
                fillColor: isChosen ? chosenColor : (isRent && canPick ? SPOT_STROKE_RENT : SPOT_STROKE_PRIVATE),
                fillOpacity: isChosen ? 0.55 : 0.35,
                strokeColor: isChosen ? chosenColor : (isRent && canPick ? SPOT_STROKE_RENT : SPOT_STROKE_PRIVATE),
                strokeWeight: isChosen ? 3 : 2,
                clickable: interactive && canPick,
              }}
              onClick={canPick && interactive ? () => onChoose(myLabel) : undefined}
            />
          );
        })}
        {Number.isInteger(chosen) && hasDrivewayVehicle(vehicle) && (() => {
          const bounds = spots[chosen]?.bounds;
          if (!bounds || !["north", "south", "east", "west"].every(key => Number.isFinite(Number(bounds[key])))) return null;
          return (
            <OverlayView position={{ lat: (Number(bounds.north) + Number(bounds.south)) / 2, lng: (Number(bounds.east) + Number(bounds.west)) / 2 }} mapPaneName={OverlayView.OVERLAY_MOUSE_TARGET}>
              <div className="ps-satellite-booked-car" style={{ width: height < 180 ? 19 : 37, transform: "translate(-50%, -50%)", pointerEvents: "none" }}>
                <DrivewayCarVisual vehicle={vehicle} />
              </div>
            </OverlayView>
          );
        })()}
      </GoogleMap>
    </div>
  );
}
function MiniCalendar({ selected, onSelect }) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [viewMonth, setViewMonth] = useState(new Date(selected.getFullYear(), selected.getMonth(), 1));

  const monthLabel = viewMonth.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const firstDay = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), 1);
  const startOffset = firstDay.getDay();
  const daysInMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const isSameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const canGoBack = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), 1) > new Date(today.getFullYear(), today.getMonth(), 1);

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <button onClick={() => canGoBack && setViewMonth(m => new Date(m.getFullYear(), m.getMonth() - 1, 1))} disabled={!canGoBack}
          style={{ background: "none", border: "1px solid " + C.concrete, borderRadius: 8, width: 30, height: 30, cursor: canGoBack ? "pointer" : "default", opacity: canGoBack ? 1 : 0.35, color: C.navy, fontSize: 14 }}>‹</button>
        <div style={{ fontWeight: 700, color: C.navy, fontSize: 14 }}>{monthLabel}</div>
        <button onClick={() => setViewMonth(m => new Date(m.getFullYear(), m.getMonth() + 1, 1))}
          style={{ background: "none", border: "1px solid " + C.concrete, borderRadius: 8, width: 30, height: 30, cursor: "pointer", color: C.navy, fontSize: 14 }}>›</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4, marginBottom: 4 }}>
        {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
          <div key={i} style={{ textAlign: "center", fontSize: 10, fontWeight: 700, color: C.muted }}>{d}</div>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4 }}>
        {cells.map((d, i) => {
          if (d === null) return <div key={i} />;
          const cellDate = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), d);
          const isPast = cellDate < today;
          const isChosen = isSameDay(cellDate, selected);
          const isToday = isSameDay(cellDate, today);
          return (
            <button key={i} disabled={isPast} onClick={() => onSelect(cellDate)} style={{
              aspectRatio: "1", borderRadius: 8, border: isChosen ? "2px solid " + C.hazard : isToday ? "1.5px solid " + C.moss : "1px solid " + C.concrete,
              background: isChosen ? C.hazard : isPast ? C.concrete : C.white, color: isChosen ? C.white : isPast ? C.muted : C.navy,
              fontSize: 12, fontWeight: isChosen || isToday ? 700 : 500, cursor: isPast ? "default" : "pointer", opacity: isPast ? 0.5 : 1,
              display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Poppins', sans-serif",
            }}>{d}</button>
          );
        })}
      </div>
    </div>
  );
}
const HOUR_OPTIONS = Array.from({ length: 96 }, (_, i) => i / 4); // every 15 minutes
const END_HOUR_OPTIONS = Array.from({ length: 191 }, (_, i) => (i + 1) / 4); // supports an end on the following day
const formatHour = (h) => {
  const normalized = ((Number(h) % 24) + 24) % 24;
  const wholeHour = Math.floor(normalized);
  const minutes = Math.round((normalized - wholeHour) * 60);
  const period = wholeHour >= 12 ? "PM" : "AM";
  const h12 = wholeHour % 12 === 0 ? 12 : wholeHour % 12;
  return `${h12}:${String(minutes).padStart(2, "0")} ${period}${Number(h) >= 24 ? " (+1 day)" : ""}`;
};
function ListingDetail({ listing, selectedEvent, onBack, onMessage, onPreviewRoute, onNavigateToParking, onChangeNavigationApp, onRequestSignIn, onVehicleUpdated, user, initialSpotPickerOpen = true }) {
  const detailHeading = useRef(null);
  useEffect(() => {
    window.scrollTo?.({top:0,left:0,behavior:'auto'});
    detailHeading.current?.focus({preventScroll:true});
  }, [listing.id]);
  const [guestCheckoutStatus,setGuestCheckoutStatus]=useState(user ? 'disabled' : 'checking');
  const [guestSessionRevision,setGuestSessionRevision]=useState(0);
  const guestAvailable=guestCheckoutStatus==='enabled';
  const [guestMode,setGuestMode]=useState(false);
  const [guestDetailsOpen,setGuestDetailsOpen]=useState(true);
  const [guestDraft,setGuestDraft]=useState(emptyGuestCheckout);
  const guestStepHeading=useRef(null);
  const bookingTimeHeading=useRef(null);
  const guestValidation=useMemo(()=>guestMode ? validateGuestCheckout(guestDraft,{requireTerms:!LEGAL_ACCEPTANCE_QA,requireName:LEGAL_POLICY_FINAL_RELEASE}) : null,[guestMode,guestDraft]);
  const guest=guestMode && !user && guestValidation?.valid ? guestValidation.guest : null;
  const checkoutIdentityReady=Boolean(user) || Boolean(guestAvailable && guest);
  function focusBookingSection(ref) {
    const target=ref.current;
    if(!target)return;
    const top=target.getBoundingClientRect?.().top;
    const headerBottom=document.querySelector?.('.ps-header')?.getBoundingClientRect?.().bottom || 0;
    if(Number.isFinite(top))window.scrollTo?.({top:Math.max(0,(window.scrollY || 0)+top-Math.max(0,headerBottom)-16),behavior:'smooth'});
    target.focus?.({preventScroll:true});
  }
  useEffect(()=>{
    if(!guestMode || user)return;
    if(guestDetailsOpen)focusBookingSection(guestStepHeading);
    else if(guest)focusBookingSection(bookingTimeHeading);
  },[guestMode,guestDetailsOpen]);
  useEffect(()=>{
    let active=true; const controller=new AbortController();
    if(user){setGuestMode(false);setGuestDraft(emptyGuestCheckout());setGuestDetailsOpen(true);setGuestCheckoutStatus('disabled');return;}
    setGuestCheckoutStatus('checking');
    fetch('/api/guest-session',{cache:'no-store',credentials:'same-origin',signal:controller.signal})
      .then(response=>response.ok ? response.json() : null)
      .then(data=>{if(active)setGuestCheckoutStatus(data?.enabled===true ? 'enabled' : data?.enabled===false ? 'disabled' : 'unavailable');})
      .catch(()=>{if(active)setGuestCheckoutStatus('unavailable');});
    return()=>{active=false;controller.abort();};
  },[user?.id,guestSessionRevision]);
  // "now" = Book Now (duration only, starts at payment). "advance" = Schedule
  // for Later (pick a date + time window). Two genuinely different booking
  // flows sharing one panel, not one flow pretending to be both.
  const initialSearchSelection = useMemo(() => {
    try { return listing.searchPeriod ? parkingSearchSelection(listing.searchPeriod) : null; }
    catch { return null; }
  }, [listing.id]);
  const [bookingMode, setBookingMode] = useState(initialSearchSelection ? "advance" : "now");

  // Book Now duration — quick-pick chips, falls back to a custom hour input.
  const NOW_DURATIONS = [1, 2];
  const [nowDuration, setNowDuration] = useState(1);
  const [nowCustomHours, setNowCustomHours] = useState("3");
  const isCustomDuration = !NOW_DURATIONS.includes(nowDuration);
  const nowDurationValidation = validateBookingDuration(isCustomDuration ? nowCustomHours : nowDuration);
  const nowHours = nowDurationValidation.hours;

  // Schedule for Later — the original date + start/end hour pickers.
  const [startHour, setStartHour] = useState(initialSearchSelection?.startHour ?? 9);
  const [endHour, setEndHour] = useState(initialSearchSelection?.endHour ?? 11);
  const [date, setDate] = useState(() => {
    if (!initialSearchSelection) return futureBookingDate(listing.timeZone);
    const [year,month,day] = initialSearchSelection.bookingDate.split('-').map(Number);
    return new Date(year,month-1,day);
  });
  const bookingDate = localCalendarDate(date);
  const advanceDurationValidation = useMemo(() => validateScheduledBooking({
    bookingDate, startHour, endHour, timeZone: listing.timeZone, maximumHours:745,
  }), [bookingDate, startHour, endHour, listing.timeZone]);
  const invalidHours = useMemo(() => invalidScheduledHours({bookingDate, timeZone: listing.timeZone}), [bookingDate, listing.timeZone]);
  const advanceHours = advanceDurationValidation.hours;
  const handleStartChange = (e) => { const v = Number(e.target.value); setStartHour(v); if (endHour <= v) setEndHour(v + 1); };
  const handleEndChange = (e) => { setEndHour(Number(e.target.value)); };
  const [showCalendar, setShowCalendar] = useState(false);

  useEffect(() => {
    const suggestion = getEventParkingSuggestion(selectedEvent);
    if (!suggestion || listing.searchPeriod) return;
    const [year, month, day] = suggestion.date.split("-").map(Number);
    setBookingMode("advance");
    setDate(new Date(year, month - 1, day));
    setStartHour(suggestion.startHour);
    setEndHour(suggestion.endHour);
  }, [selectedEvent?.id]);

  // The single source of truth for "how long, and what gets sent to
  // checkout" — depends entirely on which tab is active.
  const hours = bookingMode === "now" ? nowHours : advanceHours;
  const rawDurationError=bookingMode === "now" ? nowDurationValidation.error : advanceDurationValidation.error;
  const pricingResult=useMemo(()=>{
    if(rawDurationError)return {quote:null,error:rawDurationError};
    if(!listing.timeZone)return {quote:null,error:''};
    try{
      const start=bookingMode==='advance' ? advanceDurationValidation.window.start : new Date();
      const end=bookingMode==='advance' ? advanceDurationValidation.window.end : new Date(start.getTime()+hours*3600_000);
      return {quote:quoteListing(listing,start,end),error:''};
    }catch(error){return {quote:null,error:error.message};}
  },[listing,hours,bookingMode,advanceDurationValidation,rawDurationError]);
  const pricingQuote=pricingResult.quote;
  const durationError=rawDurationError || pricingResult.error;
  const departureDate=departureCalendarDate(bookingDate,endHour);
  const chooseLongStay=unit=>{
    const start=advanceDurationValidation.window?.start;
    if(!start)return;
    try{
      const end=unit==='month' ? parkingCalendarMonthEnd(start,listing.timeZone) : new Date(start.getTime()+(unit==='week'?168:24)*3600_000);
      setEndHour(endHourForInstant(bookingDate,end,listing.timeZone));setBookingMode('advance');
    }catch(error){setBookingError(error.message);}
  };
  const bookNowTimes = durationError ? null : formatBookNowTimes(listing.timeZone, hours);

  const [showPayment, setShowPayment] = useState(false);
  const availabilityPaused = useRef(false);
  availabilityPaused.current = showPayment;
  const [booked, setBooked] = useState(false);
  const [bookingError, setBookingError] = useState("");
  const [chosenSpot, setChosenSpot] = useState(null);
  const spotListingId = useRef(listing.id);
  useEffect(() => {
    if (spotListingId.current === listing.id) return;
    spotListingId.current = listing.id;
    setChosenSpot(null);
    setShowPayment(false);
  }, [listing.id]);
  const [showSpotPicker, setShowSpotPicker] = useState(initialSpotPickerOpen);
  const spotPickerTrigger = useRef(null);
  const bookableVehicles = guestMode && !user ? [guestVehiclePreview(guestDraft.vehicle)].filter(Boolean) : getBookableVehicles(user || {});
  const [savedVehicleId, setSelectedVehicleId] = useState("");
  const selectedVehicleId=guestMode && !user ? 'guest-checkout' : savedVehicleId;
  const [vehicleEditorOpen, setVehicleEditorOpen] = useState(() => getBookableVehicles(user || {}).length === 0);
  // The selected spot and schedule stay in place across another tab's
  // sign-out/sign-in. Rehydrate a valid saved vehicle when Auth catches up.
  const lastBookingUserId = useRef(user?.id || null);
  useEffect(() => {
    const nextId = user?.id || null;
    if (lastBookingUserId.current !== nextId) {
      // A different account should never inherit an open payment dialog.
      setShowPayment(false);
      lastBookingUserId.current = nextId;
      setVehicleEditorOpen(Boolean(nextId) && getBookableVehicles(user || {}).length === 0);
    }
    if (!user) {
      setShowPayment(false);
      return;
    }
    setSelectedVehicleId(current => bookableVehicles.some(vehicle => vehicle.id === current)
      ? current
      : (bookableVehicles.find(vehicle => vehicle.id === "primary") || bookableVehicles[0])?.id || "");
  }, [user]);
  const selectedVehicle = bookableVehicles.find(vehicle => vehicle.id === selectedVehicleId) || null;
  const bookingVehicleReady=guestMode && !user ? Boolean(guestAvailable && guest) : !vehicleEditorOpen;
  const [spotVehiclePickerOpen, setSpotVehiclePickerOpen] = useState(false);
  const spotVehiclePickerRef = useRef(null);
  const spotLayout = getListingSpotLayout(listing);
  const chooseSpot = (index) => {
    if (durationError || !bookingReady || !checkoutIdentityReady) return;
    const hostRentable = spotLayout[index]?.forRent === true;
    if (!canChooseListingSpot({
      isRealListing: numericIdForAvailability !== null,
      hostRentable,
      availableData: selectedAvailability,
      label: String.fromCharCode(65 + index),
    })) return;
    // Automatically preview the Driver Profile's complete primary vehicle
    // when first choosing a bay. Preserve an explicitly selected guest
    // vehicle on subsequent spot changes. No red cartoon car in the chosen
    // bay while a saved, bookable vehicle exists.
    const existingVehicle = bookableVehicles.find(vehicle => vehicle.id === selectedVehicleId);
    const defaultVehicle = existingVehicle
      || bookableVehicles.find(vehicle => vehicle.id === "primary")
      || bookableVehicles[0] || null;
    setChosenSpot(index);
    if (!existingVehicle && defaultVehicle) setSelectedVehicleId(defaultVehicle.id);
    // Switch vehicle is always available; don't force a dropdown open
    // when the renter already has a usable default vehicle.
    setSpotVehiclePickerOpen(!defaultVehicle);
    return true;
  };
  const chooseInlineSpot = (index) => {
    if (chooseSpot(index) !== true) return;
    // A complete guest or saved vehicle can proceed directly to review.
    // Keep the existing vehicle form reachable for Drivers who still need it.
    if (user && (!selectedVehicle || !bookingVehicleReady)) setShowSpotPicker(true);
  };
  useEffect(() => {
    if (showSpotPicker && chosenSpot !== null && spotVehiclePickerOpen) {
      spotVehiclePickerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [showSpotPicker, chosenSpot, spotVehiclePickerOpen]);
  const hasValidBounds = (s) => s?.bounds && typeof s.bounds.north === "number" && typeof s.bounds.south === "number" && typeof s.bounds.east === "number" && typeof s.bounds.west === "number";
  const hasSatelliteSpots = typeof listing.lat === "number" && typeof listing.lng === "number"
    && Array.isArray(listing.spots) && listing.spots.some(s => s.forRent)
    && listing.spots.filter(s => s.forRent).every(hasValidBounds)
    && !!import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  const availableCount = spotLayout.filter(spot => spot.forRent).length;
  const spotStates = spotLayout.map(spot => spot.forRent);
  const spotLabel = (i) => String.fromCharCode(65 + i); // A, B, C… works past the old 4-spot cap

  const numericIdForAvailability = String(listing.id).startsWith("db-") ? Number(String(listing.id).slice(3)) : null;

  const bookingReadiness = useListingBookability(numericIdForAvailability, showPayment);
  const bookingReady = bookingReadiness.status === "ready";
  useEffect(() => { if (!bookingReady) setShowPayment(false); }, [bookingReady]);

  // Glanceable "right now" badge shown near the title — always reflects this
  // instant, independent of whatever the renter has selected below.
  const [liveAvailability, setLiveAvailability] = useState(null); // null = not checked yet / demo listing
  useEffect(() => {
    if (numericIdForAvailability === null) return;
    let cancelled = false;
    let controller;
    let revision = 0;
    const load = () => {
      if (cancelled || document.visibilityState === "hidden") return;
      controller?.abort();
      controller = new AbortController();
      const attempt = ++revision;
      fetch(`/api/listing-availability?listingId=${numericIdForAvailability}&hours=1`, { cache: "no-store", signal: controller.signal })
      .then(res => res.ok ? res.json() : null)
      .then(data => { if (!cancelled && attempt === revision && data) setLiveAvailability(data); })
      .catch(() => {}); // best-effort — booking itself is still enforced server-side regardless
    };
    load();
    const timer = window.setInterval(load, 15000);
    window.addEventListener("focus", load);
    window.addEventListener("parkshare:availability-changed", load);
    document.addEventListener("visibilitychange", load);
    return () => {
      cancelled = true;
      controller?.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", load);
      window.removeEventListener("parkshare:availability-changed", load);
      document.removeEventListener("visibilitychange", load);
    };
  }, [numericIdForAvailability]);

  // Live check tied to whatever the renter has actually selected — re-runs
  // whenever the mode, duration, date, or time changes. This is what catches
  // "someone else just took the last spot for that future slot" BEFORE
  // checkout, not just at the final payment step. Uses the same
  // getSessionWindow logic server-side as the actual booking enforcement, so
  // this can never show "available" for something that then gets rejected.
  const selectedWindowKey = availabilityRequestKey({
    listingId: numericIdForAvailability,
    mode: bookingMode,
    hours,
    bookingDate: bookingMode === "advance" ? localCalendarDate(date) : "",
    startHour,
    endHour,
  });
  // A new selection window owns its response, including Now -> Later -> Now.
  // Retain the Driver's bay choice without trusting a previous window's check.
  const availabilityWindow = useMemo(() => ({}), [selectedWindowKey, listing.id]);
  const [availabilityResult, setAvailabilityResult] = useState(null);
  // A result for the *previous* day, mode or duration can never unlock a bay.
  const selectedAvailability = !durationError && availabilityResult?.window === availabilityWindow
    ? availabilityResult.data : null;
  const availabilityFailed = availabilityResult?.window === availabilityWindow
    && availabilityResult.error;
  useEffect(() => {
    if (durationError) {
      setAvailabilityResult(null);
      setChosenSpot(null);
      setShowPayment(false);
      setShowSpotPicker(false);
      return;
    }
    if (numericIdForAvailability === null) return;
    let cancelled = false;
    let controller;
    let revision = 0;
    availabilityPaused.current = false;
    setShowPayment(false);
    const params = new URLSearchParams({ listingId: String(numericIdForAvailability), hours: String(hours) });
    if (bookingMode === "advance") {
      params.set("bookingDate", localCalendarDate(date));
      params.set("startHour", String(startHour));
      params.set("endHour", String(endHour));
    }
    const load = () => {
      if (cancelled || availabilityPaused.current || document.visibilityState === "hidden") return;
      controller?.abort();
      controller = new AbortController();
      const attempt = ++revision;
      fetch(`/api/listing-availability?${params.toString()}`, { cache: "no-store", signal: controller.signal })
      .then(async res => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(res.status >= 400 && res.status < 500 && typeof data.error === "string"
          ? data.error : "Unable to verify availability. Try again shortly.");
        return data;
      })
      .then(data => {
        if (!cancelled && attempt === revision && !availabilityPaused.current) setAvailabilityResult({ key: selectedWindowKey, window: availabilityWindow, data, error: false });
      })
      .catch(error => {
        if (!cancelled && attempt === revision && !availabilityPaused.current) setAvailabilityResult({ key: selectedWindowKey, window: availabilityWindow, data: null, error: error.message || "Unable to verify availability. Try again shortly." });
      });
    };
    load();
    const timer = window.setInterval(load, 15000);
    window.addEventListener("focus", load);
    window.addEventListener("parkshare:availability-changed", load);
    document.addEventListener("visibilitychange", load);
    return () => {
      cancelled = true;
      controller?.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", load);
      window.removeEventListener("parkshare:availability-changed", load);
      document.removeEventListener("visibilitychange", load);
    };
  }, [availabilityWindow, numericIdForAvailability]);
  const chosenSpotAvailable = bookingReady && !durationError && chosenSpot !== null && canChooseListingSpot({
    isRealListing: numericIdForAvailability !== null,
    hostRentable: spotLayout[chosenSpot]?.forRent === true,
    availableData: selectedAvailability,
    label: chosenSpot !== null ? String.fromCharCode(65 + chosenSpot) : "",
  });

  const confirmBooking = async () => {
    // Only reached for demo listings — real (host-listed) bookings are now
    // written by the Stripe webhook once payment actually succeeds, since
    // the browser navigates away to Stripe's checkout page for those.
    setBookingError("");
    setShowPayment(false);
    setBooked(true);
  };

  const guestChoice=!user && <section className="ps-guest-choice" aria-label="Checkout options">
    {guestCheckoutStatus==='checking' && <p role="status">Checking guest checkout…</p>}
    {guestCheckoutStatus==='unavailable' && <>
      <p role="status">Guest checkout couldn’t be checked. Try again, or sign in to use your account.</p>
      <button type="button" className="ps-guest-secondary" onClick={()=>setGuestSessionRevision(value=>value+1)}>Try guest checkout again</button>
    </>}
    {guestAvailable && <>
      <strong>Pay and park without an account</strong>
      <p>Use guest checkout, or sign in to use your saved details.</p>
      {!guestMode && <button type="button" className="ps-guest-primary" onClick={()=>{setShowSpotPicker(false);setGuestDetailsOpen(true);setGuestMode(true);}}>Continue as guest</button>}
      {guestMode && <span role="status">Guest checkout selected · no account required</span>}
    </>}
    {guestCheckoutStatus==='disabled' && <p>Guest checkout is unavailable right now. Sign in to continue booking.</p>}
    <button type="button" className="ps-guest-signin" onClick={onRequestSignIn}>Sign in{guestAvailable ? ' instead' : guestCheckoutStatus==='disabled' ? ' to continue' : ''}</button>
  </section>;

  return (
    <div className="ps-listing-detail-page" style={{ fontFamily: "'Poppins', sans-serif" }}>
      <button onClick={onBack} style={{ background: C.amber, border: "2px solid "+C.navy, boxShadow: "0 0 0 2px " + C.white, color: C.navy, fontSize: 12, fontWeight: 700, cursor: "pointer", marginBottom: 16, padding: "5px 13px", borderRadius: 8 }}>← Back to Listings</button>

      <h2 ref={detailHeading} tabIndex={-1} className="ps-listing-detail-heading" style={{ fontFamily: "'Poppins', sans-serif", color: C.navy, fontSize: 20, margin: "0 0 14px" }}>{listing.title}</h2>
      {!bookingReady && <div className="ps-listing-bookability-notice" role={bookingReadiness.status === "unknown" ? "alert" : "status"}>
        <strong>{bookingReadiness.status === "paused" ? "Listing paused" : bookingReadiness.status === "not_ready" ? "Not bookable yet" : bookingReadiness.status === "checking" ? "Checking booking status" : "Booking status unavailable"}</strong>
        <p>{bookingReadinessMessage(bookingReadiness.status)}</p>
        {bookingReadiness.status !== "checking" && <button type="button" className="ps-tap-target" onClick={bookingReadiness.retry}>Check again</button>}
      </div>}
      {!user && !booked && <section className="ps-listing-guest-entry" aria-label="Start your booking">
        <h3 ref={guestStepHeading} tabIndex={-1} className="ps-booking-step-heading">1. {guestMode ? 'Your guest details' : 'Choose how to book'}</h3>
        {guestChoice}
        {guestMode && guestAvailable && (guestDetailsOpen || !guest ? <>
          <GuestCheckoutFields value={guestDraft} onChange={setGuestDraft} />
          <button type="button" className="ps-guest-primary" disabled={!guest} onClick={()=>{if(guest)setGuestDetailsOpen(false);}}>Continue to parking time</button>
          {!guest && <p className="ps-booking-step-help">Enter your {LEGAL_POLICY_FINAL_RELEASE ? "full name, email and vehicle details" : "email and vehicle details"} to continue.</p>}
        </> : <div className="ps-guest-details-ready">
          <strong>Guest details ready</strong>
          <span>Receipt and booking link: {guest.email}</span>
          <span>{formatVehicleVisualSummary(guest.vehicle)} · {guest.vehicle.licensePlate}</span>
          <button type="button" className="ps-guest-secondary" onClick={()=>setGuestDetailsOpen(true)}>Edit guest details</button>
        </div>)}
      </section>}

      <div className="ps-listing-detail-columns">
      <section className="ps-listing-detail-overview" aria-label="Parking listing overview">
      <ListingPhotoGallery listing={listing} />

      <ListingRatesOverview listing={listing} />
      <p style={{ color: C.muted, fontSize: 12, marginBottom: listing.walkLabel ? 7 : 10 }}>📍 {listing.address || "Address unavailable"}{listing.walkLabel ? "" : ` · ${listing.distance}`}</p>
      {listing.walkLabel && <WalkingTimeLabel label={listing.walkLabel} className="ps-listing-detail-walk-time" />}

      <div style={{ marginBottom: 14 }}>
        <Btn small variant="outline" onClick={() => onPreviewRoute(listing)}>{listing.locationPrecision === "approximate" ? "Preview approximate route" : "Preview route"}</Btn>
      </div>

      {bookingReady && liveAvailability && (
        <div style={{ marginBottom: 10 }}>
          {liveAvailability.available ? (
            <Badge color={C.moss}>🟢 {liveAvailability.spacesFree} spot{liveAvailability.spacesFree === 1 ? "" : "s"} available now</Badge>
          ) : (
            <Badge color={C.amber}>🔴 Full right now — no spots free</Badge>
          )}
        </div>
      )}

      <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        {listing.features.map(f => <Badge key={f}>{f}</Badge>)}
      </div>
      {listing.availability && (
        <div style={{ background: C.warmWhite, border: "1px solid " + C.concrete, borderRadius: 9, padding: "8px 10px", marginBottom: 12 }}>
          <div style={{ fontSize: 10, color: C.muted, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.04em" }}>Host availability</div>
          <div style={{ marginTop: 2, color: C.navy, fontSize: 11, fontWeight: 700 }}>🗓 {formatAvailabilitySummary(listing.availability)}</div>
        </div>
      )}

      {listing.description && (
        <p style={{ color: C.navy, fontSize: 13, lineHeight: 1.6, margin: "0 0 16px" }}>{listing.description}</p>
      )}

      {selectedEvent && <EventDestinationSummary event={selectedEvent} />}
      {selectedEvent && listing.eventAccessStatus === "warning" && (
        <div className="ps-listing-event-access-warning" role="note">
          <strong>⚠️ Confirm driveway access for this event</strong>
          <span>{listing.eventAccessNote || "Event-day traffic or road restrictions may affect the final approach to this parking space."}</span>
        </div>
      )}

      </section>
      {/* Book panel */}
      <aside className="ps-listing-detail-booking" aria-label="Book this parking space">
      {booked ? (
        <div style={{ background: C.mossLight, border: "1px solid "+C.moss, borderRadius: 12, padding: 18, marginBottom: 20, textAlign: "center" }}>
          <div style={{ fontSize: 28, marginBottom: 6 }}>🎉</div>
          <div style={{ fontWeight: 700, color: C.moss, fontSize: 15, marginBottom: 4 }}>Booking confirmed!</div>
          <div style={{ fontSize: 13, color: C.moss, marginBottom: 12 }}>Check My Bookings for details.</div>
          {listing.locationPrecision === "approximate" ? (
            <div role="status" style={{ fontSize: 12, color: C.navy, marginBottom: 10 }}>
              The exact driveway address and navigation unlock in My Bookings after payment is confirmed.
            </div>
          ) : (
            <>
              <div className="ps-booking-navigation-group">
                <Btn small variant="amber" onClick={() => onNavigateToParking(listing)}>🧭 Navigate to parking</Btn>
                <button type="button" className="ps-change-navigation-app" onClick={() => onChangeNavigationApp(listing)}>Change app</button>
              </div>
              <RidesharePickupCard listing={listing} />
            </>
          )}
        </div>
      ) : (
        <div style={{ background: C.warmWhite, border: "1px solid "+C.concrete, borderRadius: 12, padding: 18, marginBottom: 20 }}>
          <div style={{ fontWeight: 700, color: C.navy, marginBottom: 12 }}>Book this spot</div>
          <h3 ref={bookingTimeHeading} tabIndex={-1} className="ps-booking-step-heading">{user ? '1. Parking time' : '2. Parking time'}</h3>

          {selectedEvent && (
            <div className="ps-event-booking-guidance">
              <strong>Suggested for your event</strong>
              <span>Arrival is set {EVENT_ARRIVAL_BUFFER_MINUTES} minutes before the event{selectedEvent.endsAt ? ` and departure ${EVENT_DEPARTURE_BUFFER_MINUTES} minutes after it ends.` : ". The event has no confirmed end time, so please choose your departure time."}</span>
            </div>
          )}

          {/* Mode toggle — two genuinely different flows, not one flow with
              a confusing default. Switching modes clears the stale
              availability result so nothing shown is ever for the wrong mode. */}
          <div style={{ display: "flex", background: C.concrete, borderRadius: 10, padding: 2, marginBottom: 16 }}>
            {[["now", "⚡ Book Now"], ["advance", "📅 Schedule for Later"]].map(([mode, label]) => (
              <button key={mode} onClick={() => {
                if (mode === "advance" && bookingMode !== "advance" && !selectedEvent) {
                  setDate(futureBookingDate(listing.timeZone)); setStartHour(9); setEndHour(11);
                }
                setBookingMode(mode);
              }} style={{
                flex: 1, padding: "9px 4px", borderRadius: 8, border: "none", cursor: "pointer",
                fontFamily: "'Poppins', sans-serif", fontSize: 11, fontWeight: 700,
                background: bookingMode === mode ? C.white : "transparent",
                color: bookingMode === mode ? C.navy : C.muted,
              }}>{label}</button>
            ))}
          </div>

          {bookingMode === "now" ? (
            <>
              <div style={{ fontSize: 11, color: C.muted, marginBottom: 12 }}>
                Starts the moment you pay · {bookNowTimes?.start || (durationError ? "Enter a valid duration" : "Listing local time unavailable")}
              </div>
              <p role="note" style={{ fontSize: 12, color: C.navy, lineHeight: 1.6 }}>Book Now starts immediately after payment and cannot be cancelled in the app. Contact MyParkShare support to request a refund review.</p>
              <div style={{ fontSize: 12, color: C.muted, marginBottom: 8 }}>How long do you need?</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
                {NOW_DURATIONS.map(d => (
                  <button key={d} onClick={() => setNowDuration(d)} style={{
                    padding: "8px 14px", borderRadius: 8, cursor: "pointer", fontFamily: "'Poppins', sans-serif",
                    fontSize: 12, fontWeight: 700,
                    background: nowDuration === d ? C.amber : C.white,
                    border: nowDuration === d ? "2px solid " + C.navy : "1px solid " + C.concrete,
                    color: C.navy,
                  }}>{d + " hr"}</button>
                ))}
                <button onClick={() => setNowDuration("custom")} style={{
                  padding: "8px 14px", borderRadius: 8, cursor: "pointer", fontFamily: "'Poppins', sans-serif",
                  fontSize: 12, fontWeight: 700,
                  background: isCustomDuration ? C.amber : C.white,
                  border: isCustomDuration ? "2px solid " + C.navy : "1px solid " + C.concrete,
                  color: C.navy,
                }}>Custom</button>
              </div>
              {isCustomDuration && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                  <input id="booking-custom-hours" type="number" min="1" max={MAX_BOOKING_HOURS} step="0.25" value={nowCustomHours} onChange={e => setNowCustomHours(e.target.value)}
                    aria-invalid={Boolean(durationError)} aria-describedby={durationError ? "booking-duration-help booking-duration-error" : "booking-duration-help"}
                    style={{ width: 70, border: "1px solid "+C.concrete, borderRadius: 8, padding: "8px 10px", fontSize: 13, color: C.navy, fontFamily: "'Poppins', sans-serif" }} />
                  <label htmlFor="booking-custom-hours" style={{ fontSize: 12, color: C.muted }}>hours</label>
                </div>
              )}
              {isCustomDuration && <p id="booking-duration-help" style={{ fontSize: 11, color: C.muted, marginTop: 0 }}>1–744 hours (31 days), in 15-minute increments.</p>}
              {durationError && <p id="booking-duration-error" role="alert" style={{ fontSize: 12, color: C.red }}>{durationError}</p>}
              {!durationError && <div style={{ fontSize: 12, color: C.navy, fontWeight: 700, marginBottom: 4 }}>
                {bookNowTimes ? `Ends around ${bookNowTimes.end}` : "Estimated departure unavailable until the listing's time zone is verified."}
              </div>}
            </>
          ) : (
            <>
              <div style={{ marginBottom: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <div style={{ fontSize: 12, color: C.muted }}>Date</div>
                  <button onClick={() => setShowCalendar(true)} style={{ background: "none", border: "none", color: C.navy, fontWeight: 700, fontSize: 12, textDecoration: "underline", cursor: "pointer" }}>Change</button>
                </div>
                <button onClick={() => setShowCalendar(true)} style={{ width: "100%", textAlign: "left", background: C.white, border: "1.5px solid " + C.concrete, borderRadius: 8, padding: "10px 14px", fontFamily: "'Poppins', sans-serif", cursor: "pointer", display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 16 }}>📅</span>
                  <span style={{ fontWeight: 700, color: C.navy, fontSize: 14 }}>{date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}</span>
                </button>
              </div>
              <div style={{ marginBottom: 8, paddingTop: 14, borderTop: "1px solid "+C.concrete }}>
                <div style={{ fontSize: 12, color: C.muted, marginBottom: 8 }}>Time needed</div>
                <label style={{display:'block',fontSize:12,marginBottom:10}}>Departure date
                  <input aria-label="Parking departure date" type="date" min={bookingDate} value={departureDate} onChange={event=>{const value=endHourForDate(bookingDate,event.target.value,endHour%24);if(Number.isFinite(value))setEndHour(value);}}
                    style={{display:'block',width:'100%',boxSizing:'border-box',minHeight:44,border:'1px solid '+C.concrete,borderRadius:8,padding:8,fontFamily:'inherit'}} />
                </label>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <select value={startHour} onChange={handleStartChange} aria-label="Parking start time" aria-invalid={Boolean(durationError)} aria-describedby={durationError ? "booking-schedule-error" : undefined} style={{ flex: 1, border: "1px solid "+C.concrete, borderRadius: 8, padding: "8px 10px", fontSize: 13, color: C.navy, fontFamily: "'Poppins', sans-serif", background: C.white }}>
                    {HOUR_OPTIONS.map(h => <option key={h} value={h} disabled={invalidHours.has(h)}>{formatHour(h)}{invalidHours.has(h) ? " (unavailable — clock change)" : ""}</option>)}
                  </select>
                  <span style={{ color: C.muted, fontSize: 13 }}>to</span>
                  <select value={endHour} onChange={handleEndChange} aria-label="Parking end time" aria-invalid={Boolean(durationError)} aria-describedby={durationError ? "booking-schedule-error" : undefined} style={{ flex: 1, border: "1px solid "+C.concrete, borderRadius: 8, padding: "8px 10px", fontSize: 13, color: C.navy, fontFamily: "'Poppins', sans-serif", background: C.white }}>
                    {HOUR_OPTIONS.map(clock=>clock+Math.floor(endHour/24)*24).filter(h=>h>startHour).map(h => <option key={h} value={h} disabled={invalidHours.has(h)}>{formatHour(h%24)}{invalidHours.has(h) ? " (unavailable — clock change)" : ""}</option>)}
                  </select>
                </div>
                <p role="note" style={{ fontSize: 12, color: C.navy, margin: "8px 0" }}>
                  {listing.timeZone ? `Times use ${listing.timeZone} local time.` : "Listing time zone unavailable."}
                </p>
                {durationError ? (
                  <div id="booking-schedule-error" role="alert" style={{ fontSize: 11, color: C.red, fontWeight: 700, marginTop: 6 }}>
                    {durationError} Adjust the start or end time.
                  </div>
                ) : <div style={{ fontSize: 11, color: C.moss, fontWeight: 700, marginTop: 6 }}>{hours} hour{hours > 1 ? "s" : ""} total{advanceHours !== endHour - startHour ? " · adjusted for the clock change" : ""}</div>}
              </div>
            </>
          )}

          <div className="ps-booking-length-options" role="group" aria-label="Quick booking lengths">
            {[['day','Day','One day'],['week','Week','One week'],['month','Month','One calendar month']].map(([unit,label,description])=><button type="button" key={unit} className="ps-tap-target" aria-label={description} title={description} onClick={()=>chooseLongStay(unit)} style={{border:'1px solid '+C.navy,borderRadius:8,background:C.amberLight,color:C.navy,padding:'8px 4px',fontFamily:'inherit',fontWeight:600,fontSize:11}}>{label}</button>)}
          </div>
          {/* Live check tied to exactly what's selected above — re-runs on
              every duration/date/time change, so this never lags behind
              what's actually being booked. */}
          {bookingReady && !durationError && numericIdForAvailability !== null && (
            selectedAvailability === null ? (
              <div role="status" style={{ fontSize: 10, color: availabilityFailed ? C.red : C.muted, marginBottom: 8 }}>{availabilityFailed || "Checking availability… Spot selection is temporarily disabled."}</div>
            ) : selectedAvailability.available ? (
              <div style={{ display: "flex", alignItems: "center", gap: 5, background: C.mossLight, border: "1px solid "+C.moss, borderRadius: 6, padding: "5px 8px", marginBottom: 8 }}>
                <span style={{ fontSize: 10 }}>🟢</span>
                <span style={{ fontSize: 10, color: C.moss, fontWeight: 700 }}>
                  {selectedAvailability.spacesFree} of {selectedAvailability.spacesTotal} free for that {bookingMode === "now" ? "time" : "slot"} — confirmed again at checkout
                </span>
              </div>
            ) : (
              <div style={{ display: "flex", alignItems: "center", gap: 5, background: C.amberLight, border: "1px solid "+C.amber, borderRadius: 6, padding: "5px 8px", marginBottom: 8 }}>
                <span style={{ fontSize: 10 }}>🔴</span>
                <span style={{ fontSize: 10, color: C.navy, fontWeight: 700 }}>
                  {listingAvailabilityMessage(selectedAvailability, bookingMode)}
                </span>
              </div>
            )
          )}

          <div style={{ marginBottom: 14, paddingTop: 14, borderTop: "1px solid "+C.concrete }}>
            <h3 className="ps-booking-step-heading">{user ? '2. Choose your spot' : '3. Choose your spot'}</h3>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ fontSize: 12, color: C.muted }}>Parking spot</div>
              <button ref={spotPickerTrigger} className="ps-tap-target" type="button" disabled={Boolean(durationError) || !bookingReady || !checkoutIdentityReady} onClick={() => { if (!durationError && bookingReady && checkoutIdentityReady) setShowSpotPicker(true); }} style={{ background: "none", border: "none", color: C.navy, fontWeight: 700, fontSize: 12, textDecoration: "underline", cursor: durationError ? "default" : "pointer" }}>{chosenSpot === null ? "Choose spot" : "Change"}</button>
            </div>
            {!checkoutIdentityReady && <p className="ps-booking-step-help">Complete step 1 before choosing a spot. <button type="button" onClick={()=>{if(guestMode)setGuestDetailsOpen(true);focusBookingSection(guestStepHeading);}}>Go to step 1</button></p>}
            <ListingParkingLayoutOverview listing={listing} interactive
              chosen={chosenSpotAvailable ? chosenSpot : null} onChoose={chooseInlineSpot}
              availableData={selectedAvailability} isRealListing={numericIdForAvailability !== null}
              selectionEnabled={bookingReady && !durationError && checkoutIdentityReady}
              selectionNotice={!checkoutIdentityReady ? '' : !bookingReady ? bookingReadinessMessage(bookingReadiness.status)
                : durationError || availabilityFailed || ''} />
            <div style={{ fontWeight: 700, fontSize: 15, color: chosenSpot === null ? C.muted : C.navy, marginTop: 2 }}>
              {chosenSpot === null ? "Not selected yet" : "Spot " + spotLabel(chosenSpot)}
              {selectedVehicle && <div style={{ fontSize: 11, fontWeight: 600, color: C.muted, marginTop: 3 }}>{formatVehicleVisualSummary(selectedVehicle)}</div>}
            </div>
            {bookingReady && chosenSpot !== null && selectedAvailability && !chosenSpotAvailable && (
              <div role="status" style={{ fontSize: 11, color: C.red, marginTop: 6 }}>
                Spot {spotLabel(chosenSpot)} is unavailable for this time. Choose another spot or change the date, time or duration.
              </div>
            )}
          </div>
          <h3 className="ps-booking-step-heading">{user ? '3. Review and pay' : '4. Review and pay'}</h3>
          {pricingQuote && <div style={{fontSize:11,color:C.navy,margin:'12px 0'}}>
            {pricingQuote.breakdown.map(line=><div key={line.unit} style={{display:'flex',justifyContent:'space-between'}}><span>{pricingLineLabel(line)}</span><span>{money(line.amountCents/100)}</span></div>)}
            <div style={{display:'flex',justifyContent:'space-between'}}><span>Service fee (15%)</span><span>{money(pricingQuote.serviceFeeCents/100)}</span></div>
            <p>Continuous access for the selected dates. Leave and return with the booked vehicle. No automatic renewal.</p>
          </div>}
          <div className="ps-booking-reserve-row" style={{ paddingTop: 14, borderTop: "1px solid "+C.concrete }}>
            <div>
              <div style={{ fontSize: 11, color: C.muted }}>Total (incl. fees)</div>
              {durationError ? <div style={{ fontSize: 12, color: C.muted }}>Enter a valid duration to see the total.</div>
                : <div style={{ fontWeight: 800, fontSize: 24, color: C.amber }}>{money((pricingQuote || calculateBookingAmounts(listing.price, hours)).totalCents / 100)}</div>}
            </div>
            <Btn variant="amber" onClick={() => { if (!durationError && checkoutIdentityReady && chosenSpotAvailable && selectedVehicle && bookingVehicleReady) setShowPayment(true); }} disabled={Boolean(durationError) || !checkoutIdentityReady || !chosenSpotAvailable || !selectedVehicle || !bookingVehicleReady}>Reserve & pay →</Btn>
          </div>

        </div>
      )}
      </aside>
      <section className="ps-listing-detail-extra" aria-label="Parking space details">
 {typeof listing.lat === "number" && typeof listing.lng === "number" && (
        <SpotMapBoundary fallback={null}>
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: C.muted, marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.04em" }}>{listing.locationPrecision === "approximate" ? "📍 Approximate parking area" : "📍 Driveway location"}</div>
            <ListingSatelliteView lat={listing.lat} lng={listing.lng} spots={(listing.spots || []).filter(hasValidBounds)} />
          </div>
        </SpotMapBoundary>
      )}

      {/* Host */}
      <div className="ps-listing-host-row" style={{ background: C.warmWhite, border: "1px solid "+C.concrete, borderRadius: 10, padding: "12px 16px", marginBottom: 16 }}>
        <div className="ps-listing-host-identity">
          <div style={{ width: 38, height: 38, flexShrink: 0, borderRadius: "50%", background: C.navy, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>{listing.hostImg}</div>
          <div className="ps-listing-host-copy">
            <div style={{ fontWeight: 700, fontSize: 13, color: C.navy }}>{listing.host}</div>
            <div style={{ fontSize: 11, color: C.muted }}>Host · {listing.spaces} space{listing.spaces > 1 ? "s" : ""}</div>
          </div>
        </div>
        <Btn small variant="outline" onClick={() => onMessage(listing)}>💬 Message</Btn>
      </div>

      </section>
      </div>
{showCalendar && (
        <Modal title="Choose a date" onClose={() => setShowCalendar(false)}>
          <MiniCalendar selected={date} onSelect={(d) => { setDate(d); setShowCalendar(false); }} />
        </Modal>
      )}
      {showSpotPicker && bookingReady && !durationError && checkoutIdentityReady && (
        <Modal nativeModal returnFocus={() => spotPickerTrigger.current} title={"Choose your spot — " + listing.title} onClose={() => setShowSpotPicker(false)}>
          {isListingImageUrl(listing.img) && (
            <div style={{ borderRadius: 12, overflow: "hidden", marginBottom: 14, height: 140, background: C.concrete }}>
              <ListingThumb listing={listing} size="100%" />
            </div>
          )}
          <p style={{ fontSize: 12, color: C.muted, marginTop: -6, marginBottom: 14 }}>
            {selectedAvailability
              ? listingAvailabilityMessage(selectedAvailability, bookingMode)
              : numericIdForAvailability !== null
                ? (availabilityFailed ? "Availability could not be checked. Please retry later." : "Checking this time slot. Spot selection will unlock when availability is confirmed.")
                : `This demo driveway has ${availableCount} spot${availableCount !== 1 ? "s" : ""} for rent.`}
          </p>
          {bookingMode === "now" && (
            <button type="button" className="ps-spot-schedule-later" onClick={() => {
              if (!selectedEvent) {
                setDate(futureBookingDate(listing.timeZone)); setStartHour(9); setEndHour(11);
              }
              setBookingMode("advance");
              setShowSpotPicker(false);
            }} style={{ background: C.amber, color: C.navy, border: "1px solid " + C.navy, borderRadius: 8, padding: "9px 14px", fontWeight: 700, cursor: "pointer", marginBottom: 14 }}>
              Schedule for Later — choose a date &amp; time
            </button>
          )}
          {hasSatelliteSpots ? (
                <SpotMapBoundary fallback={<SpotPicker availableCount={availableCount} chosen={chosenSpot} onChoose={chooseSpot} spotStates={spotStates} availableData={selectedAvailability} isRealListing={numericIdForAvailability !== null} vehicle={selectedVehicle} />}>
                  <div style={{ marginBottom: 16 }}>
                    <ListingSatelliteView lat={listing.lat} lng={listing.lng} spots={listing.spots} interactive={numericIdForAvailability === null || selectedAvailability?.available === true} chosen={chosenSpotAvailable ? chosenSpot : null} onChoose={chooseSpot} height={260} vehicle={selectedVehicle} availableData={selectedAvailability} isRealListing={numericIdForAvailability !== null} />
                  </div>
                </SpotMapBoundary>
              ) : (
                <SpotPicker availableCount={availableCount} chosen={chosenSpot} onChoose={chooseSpot} spotStates={spotStates} availableData={selectedAvailability} isRealListing={numericIdForAvailability !== null} vehicle={selectedVehicle} />
              )}
          {chosenSpot !== null && (
            <section className="ps-spot-vehicle-panel" ref={spotVehiclePickerRef} aria-label="Choose the vehicle you will park">
              <div className="ps-spot-vehicle-heading">
                <div>
                  <strong>Vehicle for Spot {spotLabel(chosenSpot)}</strong>
                  <small>Select your vehicle to preview it in the driveway.</small>
                </div>
                {selectedVehicle && !guestMode && (
                  <button type="button" className="ps-spot-change-vehicle" aria-expanded={spotVehiclePickerOpen}
                    aria-controls="spot-vehicle-choices" onClick={() => setSpotVehiclePickerOpen(open => !open)}>
                    {spotVehiclePickerOpen ? "Done" : "Switch vehicle"} <span aria-hidden="true">{spotVehiclePickerOpen ? "▴" : "▾"}</span>
                  </button>
                )}
              </div>
              {selectedVehicle && !spotVehiclePickerOpen && (
                <div className="ps-spot-selected-vehicle">
                  <VehicleBadge vehicle={selectedVehicle} compact />
                  <span><strong>{selectedVehicle.label}</strong><small>{formatVehicleVisualSummary(selectedVehicle)}</small><em>{selectedVehicle.licensePlate}</em></span>
                  <span className="ps-spot-vehicle-check" aria-hidden="true">✓</span>
                </div>
              )}
              {guestMode && !user ? <p className="ps-booking-step-help">Guest receipt: {guest.email}</p> : bookableVehicles.length === 0 ? (
                <p className="ps-booking-vehicle-missing" role="alert">
                  {user ? "Add a vehicle below before reserving. Make, model, colour and plate are required." : "Sign in to add your vehicle before reserving."}
                </p>
              ) : spotVehiclePickerOpen && (
                <div id="spot-vehicle-choices" className="ps-booking-vehicle-options ps-spot-vehicle-dropdown" role="radiogroup" aria-label="Select your parking vehicle">
                  {bookableVehicles.map(vehicle => {
                    const isSelected = selectedVehicleId === vehicle.id;
                    return (
                      <button type="button" key={vehicle.id} className={isSelected ? "is-selected" : ""}
                        role="radio" aria-checked={isSelected}
                        onClick={() => { setSelectedVehicleId(vehicle.id); setSpotVehiclePickerOpen(false); }}>
                        <VehicleBadge vehicle={vehicle} compact />
                        <span><strong>{vehicle.label}</strong><small>{formatVehicleVisualSummary(vehicle)}</small><em>{vehicle.licensePlate}</em></span>
                        <i aria-hidden="true">{isSelected ? "✓" : ""}</i>
                      </button>
                    );
                  })}
                </div>
              )}
              {user && (vehicleEditorOpen ? (
                <BookingVehicleForm key={user.id} user={user}
                  onCancel={() => setVehicleEditorOpen(false)}
                  onSaved={vehicle => {
                    onVehicleUpdated?.({id:user.id,...vehicle});
                    setSelectedVehicleId("primary");
                    setSpotVehiclePickerOpen(false);
                    setVehicleEditorOpen(false);
                  }} />
              ) : (
                <button type="button" className="ps-booking-vehicle-edit" onClick={() => setVehicleEditorOpen(true)}>
                  {bookableVehicles.some(vehicle => vehicle.id === "primary") ? "Edit primary vehicle" : "Add vehicle"}
                </button>
              ))}
            </section>
          )}
          <Btn variant="amber" full
            onClick={() => { if (chosenSpotAvailable && selectedVehicle && bookingVehicleReady) setShowSpotPicker(false); }}
            disabled={!chosenSpotAvailable || !selectedVehicle || !bookingVehicleReady}>
            {chosenSpot === null ? "Pick a spot to continue" : guestMode && !guest ? "Complete guest details to continue" : !selectedVehicle ? "Select a vehicle to continue" : "Confirm Spot " + spotLabel(chosenSpot)}
          </Btn>
        </Modal>
      )}

      <ReviewsSection listing={listing} user={user} />

      {showPayment && bookingReady && !durationError && checkoutIdentityReady && (
      <PaymentModal
          key={bookingCheckoutKey({ listing, hours, chosenSpot, date: bookingMode === "advance" ? date : undefined,
            startHour: bookingMode === "advance" ? startHour : undefined, endHour: bookingMode === "advance" ? endHour : undefined,
            selectedEvent, selectedVehicleId, user, guest })}
          listing={listing}
          hours={hours}
          pricingQuote={pricingQuote}
          chosenSpot={chosenSpot}
          date={bookingMode === "advance" ? date : undefined}
          startHour={bookingMode === "advance" ? startHour : undefined}
          endHour={bookingMode === "advance" ? endHour : undefined}
          selectedEvent={selectedEvent}
          selectedVehicleId={selectedVehicleId}
          onVehicleChange={setSelectedVehicleId}
          availableData={selectedAvailability}
          onClose={() => setShowPayment(false)}
          onSuccess={confirmBooking}
          user={user}
          guest={guest}
        />
      )}
      {bookingError && <p style={{ color: C.red, fontSize: 12, textAlign: "center" }}>{bookingError}</p>}
    </div>
  );
}

// The email opens the actual booked listing, with its authenticated
// conversation ready to compose. Opening the link never sends a message.
function EmailMessageListing({ bookingId, user, onVehicleUpdated, onMessage, onBack, onPreviewRoute, onNavigateToParking, onChangeNavigationApp }) {
  const [context, setContext] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!user) return;
    let active = true;
    const controller = new AbortController();
    setContext(null);
    setError("");
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!active) return;
        if (!session?.access_token || session.user?.id !== user.id) throw new Error("Please sign in again to open this conversation.");
        const response = await fetch(`/api/messages?contextBookingId=${bookingId}`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: "no-store", signal: controller.signal,
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Couldn't open this booking conversation.");
        if (active) {
          setContext(data);
          onMessage(bookingMessageThread(data));
        }
      } catch (err) {
        if (active) setError(err.message || "Couldn't open this booking conversation.");
      }
    })();
    return () => { active = false; controller.abort(); };
  }, [bookingId, user?.id, onMessage]);

  if (error) return <div style={{ padding: "40px 24px", textAlign: "center" }}><p role="alert" style={{ color: C.red }}>{error}</p><Btn variant="outline" onClick={onBack}>Back to parking</Btn></div>;
  if (!context) return <div role="status" style={{ padding: "40px 24px", textAlign: "center", color: C.muted }}>{user ? "Opening your booked listing…" : "Sign in to message your Host or Driver."}</div>;
  return <ListingDetail listing={bookingMessageListing(context)} user={user} onVehicleUpdated={onVehicleUpdated} onBack={onBack} initialSpotPickerOpen={false}
    onMessage={() => onMessage(bookingMessageThread(context))}
    onPreviewRoute={onPreviewRoute} onNavigateToParking={onNavigateToParking} onChangeNavigationApp={onChangeNavigationApp} />;
}

// Fetches host-created listings from Supabase. Browse keeps loading, error,
// and genuine empty states separate so a failed database request is never
// presented to Drivers as though there simply are no active listings.
function useAllListings() {
  const [dbListings, setDbListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [nextCursor, setNextCursor] = useState(null);
  const request = useRef(null);
  const refresh = async (append = false) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true); setError("");
    try {
      const payload = await fetchPublicParkingPage(append ? nextCursor : null, controller.signal);
      if (controller.signal.aborted) return;
      const rows = payload.listings.map(row => ({
        ...row, id: "db-" + row.id,
        title: row.title, address: row.address,
        price: row.price, pricingTariff:row.pricingTariff, rating: row.rating || 0, reviewCount: row.reviewCount || 0,
        spaces: row.spaces, features: row.features || [], description: "",
        img: isListingImageUrl(row.img) ? row.img : "🏠", photos: (row.photos || []).filter(isListingImageUrl), distance: "—",
        lat: row.lat, lng: row.lng, spots: row.spots || [], availability: null,
        host: row.host || "MyParkShare Host", hostImg: "🧑",
        locationPrecision: row.locationPrecision,
      }));
      setDbListings(current => append ? [...current, ...rows.filter(row => !current.some(old => old.id === row.id))] : rows);
      setNextCursor(payload.nextCursor || null);
    } catch (error) {
      if (!controller.signal.aborted) setError("We couldn't load available driveways right now.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };
  useEffect(() => { refresh(); return () => request.current?.abort(); }, []);
  return { listings: dbListings, loading, error, refresh: () => refresh(), hasMore: Boolean(nextCursor), loadMore: () => refresh(true) };
}

function EventSubmissionForm({ onClose }) {
  const [form, setForm] = useState({
    organizerName: "",
    organizerEmail: "",
    organizerPhone: "",
    eventName: "",
    category: "community",
    venueName: "",
    address: "",
    eventDate: "",
    startTime: "",
    endTime: "",
    description: "",
    ticketUrl: "",
    eventUrl: "",
    accessNotes: "",
    authorized: false,
    website: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const formId = useId();
  const formElement = useRef(null);
  const validationFocus = useRef(null);
  useEffect(() => {
    const shouldFocus = validationFocus.current;
    validationFocus.current = null;
    if (shouldFocus) formElement.current?.querySelector('[aria-invalid="true"]')?.focus();
  }, [fieldErrors]);
  const fieldId = field => `${formId}-${field}`;
  const fieldAttributes = field => ({id: fieldId(field), name: field, "aria-invalid": Boolean(fieldErrors[field]), "aria-describedby": [(["startTime", "endTime"].includes(field) ? `${formId}-timezone` : ""), fieldErrors[field] ? `${fieldId(field)}-error` : ""].filter(Boolean).join(" ") || undefined});
  const fieldError = field => fieldErrors[field] && <p id={`${fieldId(field)}-error`} className="ps-form-field-error">{fieldErrors[field]}</p>;
  const [reference, setReference] = useState("");
  const submissionContext = useRef(null);
  useEffect(() => {
    const context = { active: true, busy: false, complete: false };
    submissionContext.current = context;
    setSubmitting(false);
    return () => { context.active = false; };
  }, []);
  const close = () => {
    if (submissionContext.current) submissionContext.current.active = false;
    onClose();
  };
  const update = (field, value) => {
    const context = submissionContext.current;
    if (!context?.active || context.busy || context.complete) return;
    setForm(current => ({ ...current, [field]: value }));
    setFieldErrors(current => ({...current, [field]: ""}));
    setError("");
  };

  const submit = async submitEvent => {
    submitEvent.preventDefault();
    const context = submissionContext.current;
    const current = () => Boolean(context?.active && submissionContext.current === context);
    if (!current() || context.busy || context.complete) return;
    const errors = validateEventSubmissionForm(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length) { validationFocus.current = true; return; }
    context.busy = true;
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, requestType: "event-submission" }),
      });
      const result = await response.json().catch(() => ({}));
      if (!current()) return;
      if (!response.ok) throw new Error(result?.error || "Your event could not be submitted. Please try again.");
      if (result?.ok !== true || typeof result.reference !== "string" || !result.reference.trim()) {
        throw new Error("We couldn't confirm whether your event was submitted. Please check with MyParkShare Support before submitting it again.");
      }
      context.complete = true;
      setReference(result.reference.trim());
    } catch (submitError) {
      if (current()) setError(submitError?.message || "We couldn't confirm whether your event was submitted. Please check with MyParkShare Support before submitting it again.");
    } finally {
      context.busy = false;
      if (current()) setSubmitting(false);
    }
  };

  if (reference) return (
    <div className="ps-event-submission-success">
      <span aria-hidden="true">✓</span>
      <h3>Event submitted for review</h3>
      <p>Thank you. MyParkShare will verify the event details before anything is published.</p>
      <small>Reference: {reference}</small>
      <button type="button" onClick={close}>Done</button>
    </div>
  );

  return (
    <form ref={formElement} className="ps-event-submission-form" onSubmit={submit} noValidate>
      {Object.values(fieldErrors).some(Boolean) && <div className="ps-form-error-summary" role="alert"><strong>Please correct the following:</strong><ul>{Object.entries(fieldErrors).filter(([, message]) => message).map(([field, message]) => <li key={field}>{message}</li>)}</ul></div>}
      <p className="ps-event-submission-intro">Tell us about your upcoming event. Submissions are reviewed before appearing on MyParkShare.</p>
      <fieldset disabled={submitting}>
        <legend>Organizer contact</legend>
        <div className="ps-event-form-field"><label htmlFor={fieldId("organizerName")}>Organizer or organization name *</label><input {...fieldAttributes("organizerName")} value={form.organizerName} onChange={event => update("organizerName", event.target.value)} maxLength={120} required />{fieldError("organizerName")}</div>
        <div className="ps-event-form-field"><label htmlFor={fieldId("organizerEmail")}>Email address *</label><input {...fieldAttributes("organizerEmail")} type="email" value={form.organizerEmail} onChange={event => update("organizerEmail", event.target.value)} maxLength={254} required />{fieldError("organizerEmail")}</div>
        <div className="ps-event-form-field"><label htmlFor={fieldId("organizerPhone")}>Phone number</label><input {...fieldAttributes("organizerPhone")} type="tel" value={form.organizerPhone} onChange={event => update("organizerPhone", event.target.value)} maxLength={40} />{fieldError("organizerPhone")}</div>
      </fieldset>
      <fieldset disabled={submitting}>
        <legend>Event details</legend>
        <div className="ps-event-form-field is-wide"><label htmlFor={fieldId("eventName")}>Event name *</label><input {...fieldAttributes("eventName")} value={form.eventName} onChange={event => update("eventName", event.target.value)} maxLength={180} required />{fieldError("eventName")}</div>
        <div className="ps-event-form-field"><label htmlFor={fieldId("category")}>Category *</label><select {...fieldAttributes("category")} value={form.category} onChange={event => update("category", event.target.value)} required>
            {EVENT_CATEGORIES.filter(option => option.value).map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>{fieldError("category")}</div>
        <div className="ps-event-form-field"><label htmlFor={fieldId("venueName")}>Venue name *</label><input {...fieldAttributes("venueName")} value={form.venueName} onChange={event => update("venueName", event.target.value)} maxLength={180} required />{fieldError("venueName")}</div>
        <div className="ps-event-form-field is-wide"><label htmlFor={fieldId("address")}>Full event address *</label><input {...fieldAttributes("address")} value={form.address} onChange={event => update("address", event.target.value)} maxLength={300} placeholder="Street, city, province and postal code" required />{fieldError("address")}</div>
        <div className="ps-event-form-field"><label htmlFor={fieldId("eventDate")}>Date *</label><input {...fieldAttributes("eventDate")} type="date" value={form.eventDate} onChange={event => update("eventDate", event.target.value)} required />{fieldError("eventDate")}</div>
        <div className="ps-event-form-field"><label htmlFor={fieldId("startTime")}>Start time *</label><input {...fieldAttributes("startTime")} type="time" value={form.startTime} onChange={event => update("startTime", event.target.value)} required />{fieldError("startTime")}</div>
        <div className="ps-event-form-field"><label htmlFor={fieldId("endTime")}>End time</label><input {...fieldAttributes("endTime")} type="time" value={form.endTime} onChange={event => update("endTime", event.target.value)} />{fieldError("endTime")}</div>
        <div id={`${formId}-timezone`} className="ps-event-timezone-note">Times are submitted in the venue's local time. MyParkShare will confirm the timezone during review.</div>
        <div className="ps-event-form-field is-wide"><label htmlFor={fieldId("description")}>Description *</label><textarea {...fieldAttributes("description")} value={form.description} onChange={event => update("description", event.target.value)} maxLength={5000} rows={5} required />{fieldError("description")}</div>
        <div className="ps-event-form-field is-wide"><label htmlFor={fieldId("ticketUrl")}>Ticket purchase link</label><input {...fieldAttributes("ticketUrl")} type="url" value={form.ticketUrl} onChange={event => update("ticketUrl", event.target.value)} maxLength={1000} placeholder="https://" />{fieldError("ticketUrl")}</div>
        <div className="ps-event-form-field is-wide"><label htmlFor={fieldId("eventUrl")}>Official event link</label><input {...fieldAttributes("eventUrl")} type="url" value={form.eventUrl} onChange={event => update("eventUrl", event.target.value)} maxLength={1000} placeholder="https://" />{fieldError("eventUrl")}</div>
        <div className="ps-event-form-field is-wide"><label htmlFor={fieldId("accessNotes")}>Parking, accessibility, or street-closure notes</label><textarea {...fieldAttributes("accessNotes")} value={form.accessNotes} onChange={event => update("accessNotes", event.target.value)} maxLength={2000} rows={3} />{fieldError("accessNotes")}</div>
      </fieldset>
      <div><label className="ps-event-submission-consent" htmlFor={fieldId("authorized")}>
        <input {...fieldAttributes("authorized")} aria-labelledby={`${fieldId("authorized")}-label`} type="checkbox" disabled={submitting} checked={form.authorized} onChange={event => update("authorized", event.target.checked)} required />
        <span id={`${fieldId("authorized")}-label`}>I confirm that I am authorized to submit this event information and that it is accurate.</span>
      </label>{fieldError("authorized")}</div>
      <label className="ps-event-submission-honeypot" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={form.website} onChange={event => update("website", event.target.value)} /></label>
      {error && <div className="ps-discover-error" role="alert">⚠️ {error}</div>}
      <div className="ps-event-submission-actions">
        <button type="button" onClick={close}>Cancel</button>
        <button type="submit" disabled={submitting}>{submitting ? "Submitting…" : "Submit event for review"}</button>
      </div>
    </form>
  );
}

// ─── Discover View ────────────────────────────────────────────────────────────
// Restaurants and events deliberately live outside Browse. Discover helps a
// Driver choose where they are going; Browse then does one job well: parking.
function DiscoverView({ mode = null, onModeChange, onFindParking, onBrowseParking }) {
  const { isLoaded: placesLoaded } = useJsApiLoader({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY,
    libraries: GOOGLE_MAPS_LIBRARIES,
  });
  const [restaurantQuery, setRestaurantQuery] = useState("");
  const [restaurantCuisine, setRestaurantCuisine] = useState("");
  const [restaurants, setRestaurants] = useState([]);
  const [restaurantsLoading, setRestaurantsLoading] = useState(false);
  const [restaurantSearchError, setRestaurantSearchError] = useState("");
  const [eventQuery, setEventQuery] = useState("");
  const [eventCategory, setEventCategory] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [events, setEvents] = useState([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [eventSearchError, setEventSearchError] = useState("");
  const [restaurantAction, setRestaurantAction] = useState("");
  const [eventSubmissionOpen, setEventSubmissionOpen] = useState(false);

  // Scope changes retire pending work before paint. A fresh object also keeps
  // an A -> B -> A filter/mode change from reviving an earlier request.
  const searchScope = useMemo(() => ({ mode, restaurantQuery, restaurantCuisine, eventQuery, eventCategory, eventDate }),
    [mode, restaurantQuery, restaurantCuisine, eventQuery, eventCategory, eventDate]);
  const searchContext = useRef(null);
  useLayoutEffect(() => {
    const context = { scope: searchScope, active: true, busy: false, restaurants: [], events: [] };
    searchContext.current = context;
    setRestaurants([]); setEvents([]);
    setRestaurantsLoading(false); setEventsLoading(false);
    setRestaurantSearchError(""); setEventSearchError(""); setRestaurantAction("");
    setEventSubmissionOpen(false);
    return () => { context.active = false; };
  }, [searchScope]);

  const currentContext = () => {
    const context = searchContext.current;
    return context?.active && context.scope === searchScope ? context : null;
  };
  const retireSearch = () => {
    const context = currentContext();
    if (!context) return false;
    context.active = false;
    return true;
  };
  const updateFilter = (setter, previous, value) => {
    if (previous === value || !retireSearch()) return;
    setter(value);
  };
  const changeMode = nextMode => { if (retireSearch()) onModeChange(nextMode); };
  const browseParking = () => { if (retireSearch()) onBrowseParking(); };

  const restaurantDestination = restaurant => ({
    type: "restaurant",
    destination: restaurant,
    location: { lat: restaurant.lat, lng: restaurant.lng },
    query: restaurant.name,
  });
  const runRestaurants = async action => {
    const context = currentContext();
    if (!context || context.scope.mode !== "restaurants" || context.busy) return;
    context.busy = true;
    context.restaurants = [];
    const current = () => currentContext() === context;
    setRestaurants([]);
    setRestaurantsLoading(true);
    setRestaurantAction(action);
    setRestaurantSearchError("");
    try {
      if (!placesLoaded || !window.google?.maps?.importLibrary) throw new Error("Google Places is still loading. Please try again.");
      const { Place } = await google.maps.importLibrary("places");
      if (!current()) return;
      const { places } = await Place.searchByText({
        textQuery: buildRestaurantSearchText(restaurantQuery, restaurantCuisine),
        fields: ["id", "displayName", "formattedAddress", "location", "primaryType", "primaryTypeDisplayName"],
        includedType: restaurantCuisine || "restaurant",
        useStrictTypeFiltering: Boolean(restaurantCuisine),
        locationBias: { lat: 43.8561, lng: -79.5085 },
        language: "en-CA",
        region: "ca",
        maxResultCount: 12,
      });
      if (!current()) return;
      const nextRestaurants = (places || []).map(normalizeRestaurantPlace).filter(Boolean);
      context.restaurants = nextRestaurants;
      setRestaurants(nextRestaurants);
      if (action === "adventure") {
        const restaurant = chooseRandomRestaurant(nextRestaurants);
        if (restaurant) {
          setRestaurantsLoading(false); setRestaurantAction("");
          retireSearch();
          onFindParking(restaurantDestination(restaurant));
        } else setRestaurantSearchError("No restaurants were available for this adventure. Try another area or cuisine.");
      } else if (nextRestaurants.length === 0) {
        setRestaurantSearchError("No matching restaurants were found. Try another name, area, or cuisine.");
      }
    } catch (error) {
      if (!current()) return;
      context.restaurants = [];
      setRestaurants([]);
      setRestaurantSearchError(error?.message || "Restaurants could not be loaded. Please try again.");
    } finally {
      context.busy = false;
      if (current()) { setRestaurantsLoading(false); setRestaurantAction(""); }
    }
  };
  const findRestaurants = submitEvent => {
    submitEvent?.preventDefault();
    return runRestaurants("search");
  };
  const beAdventurous = () => runRestaurants("adventure");

  const findEvents = async submitEvent => {
    submitEvent?.preventDefault();
    const context = currentContext();
    if (!context || context.scope.mode !== "events" || context.busy) return;
    context.busy = true;
    context.events = [];
    const current = () => currentContext() === context;
    setEvents([]);
    setEventsLoading(true);
    setEventSearchError("");
    try {
      const earliest = new Date(Date.now() - 6 * 3600000).toISOString();
      const { data, error } = await supabase
        .from("events")
        .select("*")
        .eq("status", "published")
        .gte("starts_at", earliest)
        .order("starts_at", { ascending: true })
        .limit(100);
      if (!current()) return;
      if (error) throw error;
      const nextEvents = filterEvents(data || [], { query: eventQuery, category: eventCategory, date: eventDate });
      context.events = nextEvents;
      setEvents(nextEvents);
      if (nextEvents.length === 0) setEventSearchError("No matching events were found. Try another date, category, or area.");
    } catch (error) {
      if (!current()) return;
      context.events = [];
      setEvents([]);
      setEventSearchError("Events could not be loaded. Please try again.");
    } finally {
      context.busy = false;
      if (current()) setEventsLoading(false);
    }
  };

  const chooseRestaurant = restaurant => {
    const context = currentContext();
    if (!context || context.busy || !context.restaurants.includes(restaurant) || !retireSearch()) return;
    onFindParking(restaurantDestination(restaurant));
  };
  const chooseEvent = eventRow => {
    const context = currentContext();
    if (!context || context.busy || !context.events.includes(eventRow)) return;
    const event = normalizeEventRow(eventRow);
    if (!event || !retireSearch()) return;
    onFindParking({
      type: "event",
      destination: event,
      location: { lat: event.lat, lng: event.lng },
      query: event.name,
    });
  };

  return (
    <div className="ps-discover-view">
      <section className="ps-discover-hero">
        <span className="ps-discover-kicker">DISCOVER YOUR DESTINATION</span>
        <h1>Choose where you're going.<br />We'll help you park nearby.</h1>
        <p>Explore restaurants and events first, then continue to a clean MyParkShare parking search.</p>
      </section>

      {!mode ? (
        <section className="ps-discover-hub" aria-label="Discover destinations">
          <button type="button" className="ps-discover-choice" onClick={() => changeMode("Restaurants")}>
            <span className="ps-discover-choice-icon" aria-hidden="true">🍽️</span>
            <span>
              <small>DINING</small>
              <strong>Restaurants</strong>
              <em>Search by restaurant, area, or cuisine.</em>
            </span>
            <b>Explore restaurants →</b>
          </button>
          <button type="button" className="ps-discover-choice" onClick={() => changeMode("Events & Festivals")}>
            <span className="ps-discover-choice-icon" aria-hidden="true">🎟️</span>
            <span>
              <small>WHAT'S ON</small>
              <strong>Events & festivals</strong>
              <em>Search by event, venue, category, or date.</em>
            </span>
            <b>Explore events →</b>
          </button>
          <div className="ps-discover-direct">
            <span>Already know where you're going?</span>
            <button type="button" onClick={browseParking}>Browse parking</button>
          </div>
        </section>
      ) : (
        <section className="ps-discover-panel">
          <button type="button" className="ps-discover-back" onClick={() => changeMode("Discover")}>← Back to Discover</button>
          <div className="ps-discover-panel-heading">
            <span aria-hidden="true">{mode === "restaurants" ? "🍽️" : "🎟️"}</span>
            <div>
              <small>{mode === "restaurants" ? "DINING" : "WHAT'S ON"}</small>
              <h2>{mode === "restaurants" ? "Find a restaurant" : "Find an event or festival"}</h2>
              <p>Select a destination to see MyParkShare parking nearby.</p>
            </div>
          </div>

          {mode === "restaurants" ? (
            <>
              <form className="ps-discover-search-form" onSubmit={findRestaurants}>
                <input value={restaurantQuery} onChange={event => updateFilter(setRestaurantQuery, restaurantQuery, event.target.value)} placeholder="Restaurant name or area" aria-label="Restaurant name or area" />
                <select value={restaurantCuisine} onChange={event => updateFilter(setRestaurantCuisine, restaurantCuisine, event.target.value)} aria-label="Cuisine">
                  {RESTAURANT_CUISINES.map(option => <option key={option.value || "all"} value={option.value}>{option.label}</option>)}
                </select>
                <div className="ps-discover-search-actions">
                  <button type="submit" disabled={restaurantsLoading}>{restaurantAction === "search" ? "Searching…" : "Search restaurants"}</button>
                  <button type="button" className="is-secondary" onClick={beAdventurous} disabled={restaurantsLoading}>
                    {restaurantAction === "adventure" ? "Choosing…" : "🎲 Be Adventurous"}
                  </button>
                </div>
              </form>
              <div className="ps-discover-mascot-art" aria-hidden="true">
                <ResponsiveMascot
                  family="william-parker-v2"
                  name="ParkShare_William_Parker_30_Serving_Smiles"
                  className="ps-mascot-discover-destination"
                  sizes="(max-width: 620px) 240px, 280px"
                  decorative
                />
              </div>
              {restaurantSearchError && <div className="ps-discover-error" role="alert">⚠️ {restaurantSearchError}</div>}
              <div className="ps-discover-results">
                {restaurants.map(restaurant => (
                  <article className="ps-discover-result" key={restaurant.id}>
                    <span className="ps-discover-result-icon" aria-hidden="true">🍴</span>
                    <div>
                      <strong>{restaurant.name}</strong>
                      <small>{restaurant.cuisine}</small>
                      <p>{restaurant.address}</p>
                    </div>
                    <button type="button" onClick={() => chooseRestaurant(restaurant)}>Find parking nearby</button>
                  </article>
                ))}
              </div>
            </>
          ) : (
            <>
              <form className="ps-discover-search-form is-events" onSubmit={findEvents}>
                <input value={eventQuery} onChange={event => updateFilter(setEventQuery, eventQuery, event.target.value)} placeholder="Event name, venue, or area" aria-label="Event name, venue, or area" />
                <select value={eventCategory} onChange={event => updateFilter(setEventCategory, eventCategory, event.target.value)} aria-label="Event category">
                  {EVENT_CATEGORIES.map(option => <option key={option.value || "all"} value={option.value}>{option.label}</option>)}
                </select>
                <input type="date" value={eventDate} onChange={event => updateFilter(setEventDate, eventDate, event.target.value)} aria-label="Event date" />
                <div className="ps-discover-search-actions">
                  <button type="submit" disabled={eventsLoading}>{eventsLoading ? "Searching…" : "Search events"}</button>
                  <button type="button" className="is-secondary" onClick={() => setEventSubmissionOpen(true)}>📣 Add your event</button>
                </div>
              </form>
              <div className="ps-discover-mascot-art" aria-hidden="true">
                <ResponsiveMascot
                  family="william-parker-v2"
                  name="ParkShare_William_Parker_03_Directional_Guidance_Right"
                  className="ps-mascot-discover-destination"
                  sizes="(max-width: 620px) 240px, 280px"
                  decorative
                />
              </div>
              {eventSearchError && <div className="ps-discover-error" role="alert">⚠️ {eventSearchError}</div>}
              <div className="ps-discover-results">
                {events.map(event => {
                  const schedule = formatEventSchedule(event);
                  return (
                    <article className="ps-discover-result" key={event.id}>
                      <span className="ps-discover-result-icon" aria-hidden="true">
                        {event.imageUrl ? <img src={event.imageUrl} alt="" loading="lazy" decoding="async" /> : "🎟️"}
                      </span>
                      <div>
                        <strong>{event.name}</strong>
                        <small>{schedule.full}</small>
                        <p>{event.venueName || event.address}</p>
                      </div>
                      <button type="button" onClick={() => chooseEvent(event)}>Find parking nearby</button>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}
      {eventSubmissionOpen && (
        <Modal title="Submit an upcoming event" onClose={() => setEventSubmissionOpen(false)}>
          <EventSubmissionForm onClose={() => setEventSubmissionOpen(false)} />
        </Modal>
      )}
    </div>
  );
}

// ─── Browse View ──────────────────────────────────────────────────────────────
function BrowseView({ onVehicleUpdated, onMessage, onPreviewRoute, onNavigateToParking, onChangeNavigationApp, onOpenDiscover, onRequestSignIn, onHostClick, user, autoFocusSearch, autoLocate, initialLocation, initialQuery, initialEvent = null, initialRestaurant = null }) {
  const { isLoaded: placesLoaded } = useJsApiLoader({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY,
    libraries: GOOGLE_MAPS_LIBRARIES,
  });
  const { listings: allListings, loading: listingsLoading, error: listingsError, refresh: refreshListings, hasMore, loadMore } = useAllListings();
  // A successful, complete empty inventory is different from a search that
  // filters out otherwise available listings or a page still being loaded.
  const inventoryEmpty = !listingsLoading && !listingsError && !hasMore && allListings.length === 0;
  // A direct review link stays isolated from real inventory; the empty-state
  // preview still closes as soon as real parking becomes available.
  const [hostDemoSource, setHostDemoSource] = useState(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location?.search || "").get("demo") === "driveway" ? "link" : null);
  const hostDemoOpen = hostDemoSource === "link" || (hostDemoSource === "empty" && inventoryEmpty);
  const demoEntryRef = useRef(null);
  const previousDemoOpen = useRef(false);
  useEffect(() => {
    if (previousDemoOpen.current && !hostDemoOpen) demoEntryRef.current?.focus?.();
    previousDemoOpen.current = hostDemoOpen;
  }, [hostDemoOpen]);
  useEffect(() => {
    if (hostDemoSource === "empty" && !inventoryEmpty) setHostDemoSource(null);
  }, [hostDemoSource, inventoryEmpty]);
  const [query, setQuery] = useState("");
  const [locatedSearch, setLocatedSearch] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [loadingSug, setLoadingSug] = useState(false);
  const [sugError, setSugError] = useState(false);
  const [sort, setSort] = useState("distance");
  const [searchPeriod,setSearchPeriod] = useState(null);
  const pricedListings = useMemo(() => allListings.map(listing => {
    const pricing=searchParkingQuote(listing,searchPeriod);
    return {...listing,searchPeriod,searchQuote:pricing.quote,searchPricingError:pricing.error};
  }), [allListings,searchPeriod]);
  const changeSearchPeriod = period => {setSearchPeriod(period);if (!period && sort === 'price') setSort('distance');};
  const [selected, setSelected] = useState(null);
  const [mapSelectedId, setMapSelectedId] = useState(null);
  const [mapScrollRequest, setMapScrollRequest] = useState(0);
  const [mapSearchCenter, setMapSearchCenter] = useState(null);
  const listingColumnRef = useRef(null);
  const listingCardsRef = useRef(new Map());
  // Keep the map and listings together by default on every screen. Desktop
  // presents the two panes side by side; the mobile stylesheet stacks the
  // map above full-width listing cards so neither pane is squeezed or clipped.
  const [view, setView] = useState("split");
  const [userLoc, setUserLoc] = useState(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState(null);
  const [walkingState, setWalkingState] = useState({ key: "", routes: {}, loading: false });
  const [resolvingDestination, setResolvingDestination] = useState(false);
  const [selectedRestaurant, setSelectedRestaurant] = useState(initialRestaurant);
  const [selectedEvent, setSelectedEvent] = useState(initialEvent ? normalizeEventRow(initialEvent) : null);
  const [eventListingAccess, setEventListingAccess] = useState({});
  const debounceRef = useRef(null);
  const searchInputRef = useRef(null);
  const autocompleteTokenRef = useRef(null);
  const suggestionRequestRef = useRef(0);

  // If Google Places can't be reached, fall back to matching against our own
  // listing addresses and titles so the search field still stays useful.
  const localFallbackSuggestions = (val) => {
    return allListings
      .filter(l => validParkingCoordinate(l) && matchesParkingText(l, val))
      .slice(0, 5)
      .map(l => ({ short: l.address, full: l.title + " — " + l.address, lat: l.lat, lng: l.lng }));
  };

  const handleSearch = (val) => {
    const requestId = ++suggestionRequestRef.current;
    setQuery(val);
    if (locatedSearch) setUserLoc(null);
    setResolvingDestination(false);
    setLocating(false);
    setLocationError(null);
    setMapSelectedId(null);
    setSelectedRestaurant(null);
    setSelectedEvent(null);
    setLocatedSearch(false);
    setSuggestions([]);
    setSugError(false);
    clearTimeout(debounceRef.current);
    if (val.trim().length < 2) { setLoadingSug(false); return; }
    setLoadingSug(true);
    debounceRef.current = setTimeout(async () => {
      try {
        if (!placesLoaded || !window.google?.maps?.importLibrary) throw new Error("Places search is still loading");
        const { AutocompleteSessionToken, AutocompleteSuggestion } = await google.maps.importLibrary("places");
        if (requestId !== suggestionRequestRef.current) return;
        if (!autocompleteTokenRef.current) autocompleteTokenRef.current = new AutocompleteSessionToken();
        const { suggestions: placeSuggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: val,
          sessionToken: autocompleteTokenRef.current,
        });
        const results = placeSuggestions
          .filter(suggestion => suggestion.placePrediction)
          .slice(0, 5)
          .map(suggestion => {
            const prediction = suggestion.placePrediction;
            return {
              short: prediction.mainText?.text || prediction.text?.text || "Destination",
              full: prediction.secondaryText?.text || prediction.text?.text || "",
              prediction,
            };
          });
        if (requestId !== suggestionRequestRef.current) return;
        if (results.length === 0) {
          // No Google result — still offer matching ParkShare listings.
          const local = localFallbackSuggestions(val);
          setSuggestions(local);
        } else {
          setSuggestions(results);
        }
      } catch (e) {
        if (requestId !== suggestionRequestRef.current) return;
        // API/configuration failure — keep the field useful with local listings.
        setSugError(true);
        setSuggestions(localFallbackSuggestions(val));
      }
      setLoadingSug(false);
    }, 350);
  };

  const pickSuggestion = async (s) => {
    const requestId = ++suggestionRequestRef.current;
    clearTimeout(debounceRef.current);
    setSuggestions([]);
    setLoadingSug(false);
    setSugError(false);
    setLocationError(null);
    setLocating(false);
    setSelectedRestaurant(null);
    setSelectedEvent(null);
    setMapSelectedId(null);
    setLocatedSearch(false);
    setUserLoc(null);
    setQuery(s.short);
    setResolvingDestination(true);
    let lat = s.lat;
    let lng = s.lng;
    let destinationName = s.short;
    try {
      if (s.prediction) {
        const place = s.prediction.toPlace();
        await place.fetchFields({ fields: ["displayName", "formattedAddress", "location"] });
        lat = place.location?.lat();
        lng = place.location?.lng();
        destinationName = place.displayName || s.short;
      }
      if (requestId !== suggestionRequestRef.current) return;
      if (!validParkingCoordinate({ lat, lng })) throw new Error("Destination has no coordinates");
      setQuery(destinationName);
      setUserLoc({ lat, lng });
      setSort("distance");
      setLocatedSearch(true);
    } catch (e) {
      if (requestId === suggestionRequestRef.current) {
        setLocationError("Couldn't locate this destination. Please choose another suggestion.");
      }
    } finally {
      if (requestId === suggestionRequestRef.current) {
        autocompleteTokenRef.current = null;
        setResolvingDestination(false);
      }
    }
  };

  const clearSearch = () => {
    ++suggestionRequestRef.current;
    clearTimeout(debounceRef.current);
    autocompleteTokenRef.current = null;
    setQuery("");
    setSuggestions([]);
    setLoadingSug(false);
    setResolvingDestination(false);
    setSugError(false);
    setUserLoc(null);
    setLocatedSearch(false);
    setLocating(false);
    setLocationError(null);
    setSelectedRestaurant(null);
    setSelectedEvent(null);
    setMapSelectedId(null);
  };

  const getLocation = () => {
    const clearDeviceLocation = userLoc && !locatedSearch;
    clearSearch();
    if (clearDeviceLocation) return;
    const requestId = suggestionRequestRef.current;
    if (!navigator.geolocation) { setLocationError("Location isn't available on this device."); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      p => {
        if (requestId !== suggestionRequestRef.current) return;
        const point = { lat: p.coords.latitude, lng: p.coords.longitude };
        setLocating(false);
        if (!validParkingCoordinate(point)) { setLocationError("Couldn't get a valid location. Please search for a destination."); return; }
        setUserLoc(point);
        setSort("distance");
      },
      () => {
        if (requestId !== suggestionRequestRef.current) return;
        setLocating(false);
        setLocationError("Couldn't get your location — check your browser/location permissions.");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  useEffect(() => () => {
    ++suggestionRequestRef.current;
    clearTimeout(debounceRef.current);
  }, []);

  // Arriving from the landing page: honor whichever action the person picked there.
  useEffect(() => {
    if (validParkingCoordinate(initialLocation)) {
      // They picked a specific address from the landing page's autocomplete —
      // apply it exactly like picking a suggestion here would.
      setUserLoc(initialLocation);
      setSort("distance");
      setLocatedSearch(true);
      if (initialQuery) setQuery(initialQuery);
    } else if (autoLocate) {
      getLocation();
    } else if (initialQuery) {
      // They typed something on the landing page but didn't pick a suggestion —
      // carry the text over and let normal listing-text filtering apply.
      setQuery(initialQuery);
    } else if (autoFocusSearch && searchInputRef.current) {
      searchInputRef.current.focus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!selectedEvent?.id) {
      setEventListingAccess({});
      return () => { cancelled = true; };
    }
    supabase
      .from("event_listing_access")
      .select("listing_id, access_status, notes")
      .eq("event_id", selectedEvent.id)
      .then(({ data, error }) => {
        if (cancelled || error) return;
        setEventListingAccess(Object.fromEntries((data || []).map(row => [String(row.listing_id), {
          status: row.access_status,
          notes: row.notes || "",
        }])));
      });
    return () => { cancelled = true; };
  }, [selectedEvent?.id]);

  const candidates = nearbyParkingListings(pricedListings, {
    origin: userLoc,
    query: locatedSearch ? "" : query,
  }).filter(l => {
    if (!selectedEvent) return true;
    return eventListingAccess[String(l.id).replace(/^db-/, "")]?.status !== "blocked";
  });
  const preciseCandidates = candidates.filter(l => l.locationPrecision !== "approximate" && validParkingCoordinate(l));
  const walkingRouteInputKey = JSON.stringify([userLoc?.lat, userLoc?.lng,
    preciseCandidates.map(l => [l.id, l.lat, l.lng])]);
  const walkingRoutes = walkingState.key === walkingRouteInputKey ? walkingState.routes : {};
  const walkingRoutesLoading = Boolean(locatedSearch && placesLoaded && preciseCandidates.length
    && (walkingState.key !== walkingRouteInputKey || walkingState.loading));

  // Route only nearby, text/event-eligible listings with permitted precise coordinates.
  // Associate responses with their destination + candidate coordinates so a previous
  // destination's walking metrics can never appear in a new search.
  useEffect(() => {
    let cancelled = false;
    if (!locatedSearch || !validParkingCoordinate(userLoc) || !placesLoaded || !preciseCandidates.length) {
      setWalkingState({ key: walkingRouteInputKey, routes: {}, loading: false });
      return () => { cancelled = true; };
    }
    setWalkingState({ key: walkingRouteInputKey, routes: {}, loading: true });
    computeWalkingRoutes(preciseCandidates, userLoc)
      .then(routes => {
        if (!cancelled) setWalkingState({ key: walkingRouteInputKey, routes, loading: false });
      })
      .catch(() => {
        if (!cancelled) setWalkingState({ key: walkingRouteInputKey, routes: {}, loading: false });
      });
    return () => { cancelled = true; };
  }, [placesLoaded, locatedSearch, walkingRouteInputKey]);

  const filtered = candidates.map(l => ({
    ...l,
    eventAccessStatus: eventListingAccess[String(l.id).replace(/^db-/, "")]?.status || "available",
    eventAccessNote: eventListingAccess[String(l.id).replace(/^db-/, "")]?.notes || "",
    walkLabel: buildWalkingLabel({
      destinationSelected: locatedSearch,
      loading: walkingRoutesLoading,
      route: walkingRoutes[String(l.id)],
      distanceMiles: l.distMiles,
      approximateLocation: l.locationPrecision === "approximate",
    }),
  })).sort((a, b) => sort === "price" ? compareSearchParkingTotals(a,b) : sort === "rating" ? b.rating - a.rating
    : (parkingDistanceKm(mapSearchCenter || userLoc, a) ?? Infinity) - (parkingDistanceKm(mapSearchCenter || userLoc, b) ?? Infinity));
  const emptyState = parkingSearchEmptyState({ query, origin: userLoc, destinationSelected: locatedSearch });
  const activeMapListing = filtered.find(l => String(l.id) === mapSelectedId) || null;
  const selectMapListing = (listing) => {
    const id = listing ? String(listing.id) : null;
    setMapSelectedId(id);
    setMapScrollRequest(request => request + 1);
  };
  const listingOrderKey = JSON.stringify(filtered.map(listing => String(listing.id)));
  useLayoutEffect(() => {
    if (!mapSelectedId || view === "map") return;
    const column = listingColumnRef.current;
    const card = listingCardsRef.current.get(mapSelectedId);
    if (!column || !card || column.clientHeight <= 0 || column.scrollHeight <= column.clientHeight
      || !["auto", "scroll"].includes(window.getComputedStyle(column).overflowY)) return;
    // Read committed card positions after selection and map-centre re-sorts.
    // Move this scrollport only; scrollIntoView can also move the outer page.
    const bounds = card.getBoundingClientRect();
    const top = column.getBoundingClientRect().top + column.clientTop;
    const bottom = top + column.clientHeight;
    let next = column.scrollTop;
    if (bounds.top < top || bounds.bottom - bounds.top > column.clientHeight) next += bounds.top - top;
    else if (bounds.bottom > bottom) next += bounds.bottom - bottom;
    column.scrollTop = Math.max(0, Math.min(column.scrollHeight - column.clientHeight, next));
  }, [mapSelectedId, mapScrollRequest, listingOrderKey, view, selected]);
  const distanceLabel = (listing) => listing.walkLabel || (Number.isFinite(listing.distMiles)
    ? `${listing.locationPrecision === "approximate" ? "≈ " : ""}${(listing.distMiles * 1.60934).toFixed(1)} km from ${locatedSearch ? "destination" : "your location"}`
    : "Select a destination for walking time");

  const selectedDiscoveryDestination = selectedEvent || selectedRestaurant;
  const parkingWalkMinutes = selectedDiscoveryDestination
    ? filtered.map(listing => {
      const routeMinutes = walkingRoutes[String(listing.id)]?.minutes;
      return walkingRoutes[String(listing.id)]?.unavailable ? null : Number.isFinite(routeMinutes) ? routeMinutes : estimateWalkingMinutes(listing.distMiles);
    }).filter(Number.isFinite)
    : [];
  const nearestParkingWalkMinutes = parkingWalkMinutes.length ? Math.min(...parkingWalkMinutes) : null;
  const showLongWalkNotice = Boolean(
    selectedDiscoveryDestination
    && !walkingRoutesLoading
    && Number.isFinite(nearestParkingWalkMinutes)
    && nearestParkingWalkMinutes > 15,
  );

  // Keep the detail view in sync when a route-matrix response arrives after
  // the Driver has already opened the listing.
  const selectedListing = selected && allListings.some(listing => String(listing.id) === String(selected.id))
    ? filtered.find(listing => String(listing.id) === String(selected.id)) || selected
    : null;

  if (hostDemoOpen) return <HostDemoPreview MapComponent={ListingsMap} onClose={() => setHostDemoSource(null)} onHostClick={onHostClick} />;
  if (selectedListing) return <ListingDetail key={selectedListing.id} initialSpotPickerOpen={false} onVehicleUpdated={onVehicleUpdated} listing={selectedListing} selectedEvent={selectedEvent} onBack={() => setSelected(null)} onMessage={onMessage} onPreviewRoute={onPreviewRoute} onNavigateToParking={onNavigateToParking} onChangeNavigationApp={onChangeNavigationApp} onRequestSignIn={onRequestSignIn} user={user} />;

  const parkingStatusIcon = <img src="/icons/icon-192x192.png" alt="" width={56} height={56} style={{ display: "block", margin: "0 auto", objectFit: "contain" }} />;
  const browseStatus = listingsLoading
    ? { kind: "loading", icon: "⏳", title: "Loading available driveways…", message: "We're checking MyParkShare for nearby parking." }
    : listingsError
    ? { kind: "error", icon: "⚠️", title: "Driveways couldn't be loaded", message: listingsError }
    : inventoryEmpty
    ? { kind: "empty", icon: parkingStatusIcon, title: "Parking spaces are coming soon", message: "We're welcoming our first Hosts. No bookable parking spaces are available yet. Please check back soon." }
    : resolvingDestination
    ? { kind: "destination", icon: "⏳", title: "Finding your destination…", message: "We're checking MyParkShare for nearby parking." }
    : allListings.length === 0 && hasMore
    ? { kind: "more", icon: parkingStatusIcon, title: "More parking to explore", message: "Load more parking to continue checking available spaces." }
    : null;

  const browseStatusCard = browseStatus && (
    <div className="ps-browse-status-card" role={browseStatus.kind === "error" ? "alert" : "status"}
      style={{ maxWidth: browseStatus.kind === "empty" ? 390 : 360, background: C.white, border: "1.5px solid " + C.concrete, borderRadius: 16, padding: "24px 22px", textAlign: "center", boxShadow: "0 6px 18px rgba(14,27,46,0.08)" }}>
      <div aria-hidden="true" style={{ fontSize: 34, marginBottom: 10 }}>{browseStatus.icon}</div>
      <h2 style={{ color: C.navy, fontWeight: 800, fontSize: 16, margin: "0 0 7px" }}>{browseStatus.title}</h2>
      <p style={{ color: C.muted, fontSize: 12.5, lineHeight: 1.6, margin: ["error", "empty"].includes(browseStatus.kind) ? "0 0 14px" : 0 }}>{browseStatus.message}</p>
      {browseStatus.kind === "error" && <Btn small variant="outline" onClick={refreshListings}>Try again</Btn>}
      {browseStatus.kind === "empty" && <div className="ps-empty-parking-actions">
        <button type="button" ref={demoEntryRef} className="ps-empty-parking-preview" onClick={() => setHostDemoSource("empty")}>Preview a sample driveway</button>
        <Btn small onClick={onHostClick}>Become a Host</Btn>
      </div>}
    </div>
  );

  return (
    <div className={`ps-browse-view${inventoryEmpty ? " ps-browse-view-empty" : ""}`} style={{ fontFamily: "'Poppins', sans-serif", display: "flex", flexDirection: "column", height: "calc(100vh - 88px)" }}>

      {/* Toolbar */}
      <div className="ps-browse-toolbar" style={{ background: C.white, borderBottom: "1px solid "+C.concrete, padding: "8px 12px", flexShrink: 0 }}>
        {/* Row 1: location + search */}
        <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 6 }}>
          <div style={{ flex: 1, position: "relative" }}>
            <input className="ps-parking-search-input" ref={searchInputRef} value={query} onChange={e => handleSearch(e.target.value)} placeholder="Search destination or address…" aria-label="Search by destination, landmark, business, or address"
              style={{ width: "100%", border: "1.5px solid "+C.concrete, borderRadius: 20, padding: "6px 12px", fontSize: 12, color: C.navy, background: C.warmWhite, boxSizing: "border-box" }} />
            {loadingSug && <span style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", fontSize: 11 }}>⏳</span>}
            {/* Autocomplete dropdown */}
            {suggestions.length === 0 && sugError && !loadingSug && query.length >= 2 && (
              <div style={{ position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0, background: C.white, border: "1.5px solid "+C.concrete, borderRadius: 10, boxShadow: "0 6px 20px rgba(0,0,0,0.12)", zIndex: 500, padding: "9px 12px", fontSize: 11, color: C.muted }}>
                Couldn't reach destination search, and no MyParkShare listings matched "{query}".
              </div>
            )}
            {suggestions.length > 0 && (
              <div style={{ position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0, background: C.white, border: "1.5px solid "+C.concrete, borderRadius: 10, boxShadow: "0 6px 20px rgba(0,0,0,0.12)", zIndex: 500, overflow: "hidden" }}>
                {sugError && (
                  <div style={{ padding: "6px 12px", fontSize: 10, color: C.muted, background: C.warmWhite, borderBottom: "1px solid "+C.concrete }}>
                    Live destination search unavailable — showing MyParkShare listing matches
                  </div>
                )}
                {suggestions.map((s, i) => (
                  <div key={i} onClick={() => pickSuggestion(s)}
              style={{ padding: "9px 12px", borderBottom: i < suggestions.length - 1 ? "1px solid "+C.concrete : "none", cursor: "pointer", display: "flex", gap: 8, alignItems: "flex-start" }}>
                <span style={{ flexShrink: 0, marginTop: 1 }}>📍</span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: 12, color: C.navy, whiteSpace: "normal", wordBreak: "break-word" }}>{s.short}</div>
                  <div style={{ fontSize: 10, color: C.muted, whiteSpace: "normal", wordBreak: "break-word" }}>{s.full}</div>
                </div>
              </div>
                ))}
              </div>
            )}
          </div>
          <select aria-label="Sort parking results" value={sort} onChange={e => setSort(e.target.value)}
            style={{ flexShrink: 0, border: "1.5px solid "+C.concrete, borderRadius: 20, padding: "6px 8px", fontSize: 11, color: C.navy, cursor: "pointer", background: C.warmWhite }}>
            <option value="distance">Nearest</option>
            <option value="price" disabled={!searchPeriod}>Total price{!searchPeriod ? " · choose dates" : ""}</option>
            <option value="rating">Rating</option>
          </select>
        </div>
        <ParkingSearchDates period={searchPeriod} onChange={changeSearchPeriod} />
        {locationError && (
          <div style={{ fontSize: 11, color: C.red, marginBottom: 6 }}>⚠️ {locationError}</div>
        )}
        {/* Row 2: location button (left) and view toggles, positioned under the sort dropdown (right) */}
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <div>
            <button onClick={getLocation} title={userLoc && !locatedSearch ? "Clear location" : "Use my location"} className="ps-browse-location-button" data-active={Boolean(userLoc && !locatedSearch)}>
              <span>{locating ? "⏳" : "📍"}</span>
              <span>{locating ? "Locating…" : userLoc && !locatedSearch ? "Located" : "My location"}</span>
            </button>
          </div>
          <div style={{ display: "flex", flexShrink: 0, gap: 4 }}>
            {[["split","⊞"],["list","☰"],["map","🗺"]].map(([v,label]) => (
              <button className="ps-tap-target" key={v} aria-label={v === "split" ? "Split map and list view" : v === "list" ? "List view" : "Map view"} title={v === "split" ? "Split map and list view" : v === "list" ? "List view" : "Map view"} onClick={() => setView(v)} style={{ background: view === v ? C.navy : "transparent", color: view === v ? C.white : C.muted, border: "none", borderRadius: 18, padding: "4px 10px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>{label}</button>
            ))}
          </div>
        </div>
        {(selectedRestaurant || selectedEvent) && (
          <div className="ps-browse-destination-context">
            <span aria-hidden="true">{selectedEvent ? "🎟️" : "🍽️"}</span>
            <div>
              <small>{selectedEvent ? "Parking near event" : "Parking near restaurant"}</small>
              <strong>{selectedEvent?.name || selectedRestaurant?.name}</strong>
              <em>{selectedEvent ? (selectedEvent.venueName || selectedEvent.address) : selectedRestaurant.address}</em>
            </div>
            <button type="button" onClick={onOpenDiscover}>Choose another</button>
            {showLongWalkNotice && <p>No MyParkShare spaces within a 15-minute walk yet based on current estimates—showing nearby spaces within {PARKING_SEARCH_RADIUS_KM} km.</p>}
          </div>
        )}
        {locatedSearch && (
          <div className="ps-walking-route-warning">
            Showing parking within {PARKING_SEARCH_RADIUS_KM} km of your destination. Without a walking route, times use straight-line distance and may underestimate the walk.
          </div>
        )}
        {!locatedSearch && userLoc && <p className="ps-walking-route-warning">Showing parking within {PARKING_SEARCH_RADIUS_KM} km of your location. Distances use the listed driveway's map pin.</p>}
      </div>

      {/* Content — fills all remaining height, no scroll */}
      {hasMore && <div style={{ padding: "8px 12px", background: C.warmWhite, fontSize: 12 }}>
        Showing {allListings.length} listings. Search and sorting apply to loaded listings. {" "}
        <button type="button" disabled={listingsLoading} onClick={loadMore}>Load more parking</button>
      </div>}
      <div className={`ps-browse-content ps-browse-content-${view}${inventoryEmpty ? " ps-browse-content-empty" : ""}`} style={{ flex: 1, display: "flex", overflow: "hidden" }}>

        {browseStatus?.kind === "empty" ? (
          <div className="ps-empty-parking-scene">
            <div className="ps-empty-parking-map" aria-label="Parking area map">
              <ListingsMap listings={[]} selected={null} demoMode={false} onSelect={() => {}} onViewListing={() => {}} userLoc={userLoc} />
            </div>
            <div className="ps-empty-parking-overlay">{browseStatusCard}</div>
          </div>
        ) : browseStatus ? (
          <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>{browseStatusCard}</div>
        ) : (<>

        {/* Listing column */}
        {view !== "map" && (
          <div ref={listingColumnRef} className="ps-browse-listing-column" style={{ width: view === "split" ? "42%" : "100%", overflowY: "auto", flexShrink: 0, borderRight: view === "split" ? "1px solid "+C.concrete : "none" }}>
            <div className="ps-browse-listing-heading">{selectedEvent ? `Parking near ${selectedEvent.name}` : selectedRestaurant ? `Parking near ${selectedRestaurant.name}` : "Parking near your destination"}</div>
            {filtered.length === 0 && <ParkingSearchEmptyState state={emptyState} onClear={clearSearch} />}
            {filtered.map(l => (
              <div
                key={l.id}
                ref={node => { if (node) listingCardsRef.current.set(String(l.id), node); else listingCardsRef.current.delete(String(l.id)); }}
                data-listing-id={l.id}
                className={`ps-browse-listing-card${activeMapListing?.id === l.id ? " is-selected" : ""}`}
                onClick={() => setMapSelectedId(String(l.id))}
              >
                <button type="button" className="ps-browse-listing-main"
                  aria-label={`Show ${l.title} on map`}
                  aria-describedby={l.bookingStatus !== "ready" ? `listing-bookability-${l.id}` : undefined}
                  aria-pressed={activeMapListing?.id === l.id}
                  onClick={e => { e.stopPropagation(); setMapSelectedId(String(l.id)); }}>
                  <div className="ps-browse-listing-thumb"><ListingThumb listing={l} fontSize={30} /></div>
                  <div className="ps-browse-listing-copy">
                    <strong>{l.title}</strong>
                    <span>{l.address}</span>
                    <span className="ps-listing-rate-summary">{listingRateSummary(l)}</span>
                    {searchPeriod && <span className="ps-search-quote-note">{l.searchPricingError || `Total for selected dates · ${l.timeZone || l.time_zone} local time`}</span>}
                    <div className="ps-browse-listing-meta">
                      <span>★ {l.rating || "New"}{l.reviewCount ? ` (${l.reviewCount})` : ""}</span>
                      {l.walkLabel
                        ? <WalkingTimeLabel label={l.walkLabel} className="ps-browse-card-walk-time" />
                        : <span>{distanceLabel(l)}</span>}
                    </div>
                    {l.bookingStatus !== "ready" && <span id={`listing-bookability-${l.id}`} className="ps-browse-bookability-note">{l.bookingStatus === "paused" ? "Listing paused — not accepting bookings" : l.bookingStatus === "not_ready" ? "Not bookable yet — Host setup incomplete" : "Booking status needs checking"}</span>}
                    {l.eventAccessStatus === "warning" && <span className="ps-browse-event-access-note">⚠️ Review event-day access</span>}
                  </div>
                  <PriceTag price={l.price} pricingTariff={l.pricingTariff || l.pricing_tariff} searchQuote={l.searchQuote} size="sm" />
                </button>
                <div className="ps-browse-listing-actions">
                  <button type="button" onClick={e => { e.stopPropagation(); setMapSelectedId(String(l.id)); onPreviewRoute(l); }}>↗ Preview route</button>
                  <button type="button" aria-describedby={l.bookingStatus !== "ready" ? `listing-bookability-${l.id}` : undefined} onClick={e => { e.stopPropagation(); setSelected(l); }}>View parking</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Map column */}
        {view !== "list" && (
          <div className="ps-browse-map-column" style={{ flex: 1, padding: 6 }}>
            <div style={{ height: "100%", position: "relative", borderRadius: 10, overflow: "hidden", border: "1px solid "+C.concrete }}>
              {filtered.length === 0 && <ParkingSearchEmptyState state={emptyState} onClear={clearSearch} overlay />}
              <ListingsMap
                listings={filtered}
                selected={activeMapListing}
                onSelect={selectMapListing}
                onViewListing={setSelected}
                onPreviewRoute={onPreviewRoute}
                userLoc={userLoc}
                onSearchCenterChange={center => setMapSearchCenter(current =>
                  current && Math.abs(current.lat - center.lat) < 0.000001 && Math.abs(current.lng - center.lng) < 0.000001 ? current : center)}
              />
            </div>
          </div>
        )}
        </>)}
      </div>
    </div>
  );
}

function ParkingSearchEmptyState({ state, onClear, overlay = false }) {
  return (
    <div className={`ps-parking-search-empty${overlay ? " is-map-overlay" : ""}`} role="status" aria-live="polite">
      <strong>{state.title}</strong>
      <p>{state.message}</p>
      <button type="button" onClick={onClear}>Clear search</button>
    </div>
  );
}

// ─── Host Dashboard ───────────────────────────────────────────────────────────


function EditListingModal({ listing, onClose, onSave, isContextCurrent = () => false, returnFocus }) {
  const [pricingOptions,setPricingOptions] = useState(()=>listingRateOptions(listing));
  const [description, setDescription] = useState(listing.description || "");
  const [features, setFeatures] = useState(listing.features || []);
  // Unify both data shapes into one editable total-count + per-tile-toggle model,
  // regardless of whether this listing originally had real drawn spots (with geo
  // bounds) or just a simple total-spaces number.
  const initialTotal = listing.spots?.length || listing.spaces || 1;
  const initialSelected = listing.spots?.length
    ? listing.spots.map(s => s.forRent)
    : Array.from({ length: initialTotal }, () => true);
  const [totalSpots, setTotalSpots] = useState(initialTotal);
  const [selectedSpots, setSelectedSpots] = useState(initialSelected);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [title,setTitle] = useState(listing.title || "");
  const [availability,setAvailability] = useState(() => editableListingAvailability(listing.availability,listing.timeZone));
  const [paused,setPaused] = useState(listing.is_paused === true);
  const attempt = useRef(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; if (attempt.current) attempt.current.active = false; };
  }, []);
  const canAct = () => mounted.current && isContextCurrent();
  const close = () => {
    if (!canAct()) return;
    if (attempt.current) attempt.current.active = false;
    onClose();
  };

  const toggleSpotAt = (i) => setSelectedSpots(prev => prev.map((v, idx) => idx === i ? !v : v));
  const changeTotal = (n) => {
    const clamped = Math.max(1, Math.min(8, n));
    setTotalSpots(clamped);
    setSelectedSpots(prev => {
      const next = prev.slice(0, clamped);
      while (next.length < clamped) next.push(true); // new spots default to for-rent
      return next;
    });
  };
  const toggleFeature = (f) => setFeatures(prev => prev.includes(f) ? prev.filter(x => x !== f) : [...prev, f]);

  const save = async () => {
    if (!canAct() || attempt.current?.pending) return;
    setErr("");
    let pricing;
    try {pricing=listingPricingWrite({pricing_tariff:tariffFromOptions(pricingOptions)});} catch(error){setErr(error.message);return;}
    if (!title.trim() || title.trim().length > 200) {setErr("Enter a driveway title of at most 200 characters.");return;}
    if (availability) {const scheduleError = listingScheduleError(availability,listing.timeZone,paused); if(scheduleError){setErr(scheduleError);return;}}
    const rentableCount = selectedSpots.filter(Boolean).length;
    if (rentableCount < 1) { setErr("At least one spot needs to be marked for rent."); return; }
    const work = { active: true, pending: true };
    attempt.current = work;
    const current = () => canAct() && work.active && attempt.current === work;
    setSaving(true);
    // Preserve real geo bounds for spots that existed before (needed for the
    // satellite map view); new spots added here only exist in the simple
    // template view, since we have no real-world coordinates for them.
    const existingSpots = listing.spots || [];
    const newSpots = Array.from({ length: totalSpots }, (_, i) => ({
      id: existingSpots[i]?.id ?? "new-" + i + "-" + Date.now(),
      bounds: existingSpots[i]?.bounds ?? null,
      forRent: selectedSpots[i],
    }));
    try {
      const ok = await onSave({
        ...listing,
        ...pricing,
        title: title.trim(),
        is_paused: paused,
        availability: availability || undefined,
        description,
        features,
        spots: newSpots,
        spaces: rentableCount,
      });
      if (current() && ok) close();
    } catch (error) {
      if (current()) setErr(error?.message || "Couldn't confirm saved changes. Refresh your listing before retrying.");
    } finally {
      work.pending = false;
      if (current()) setSaving(false);
    }
  };

  return (
    <Modal nativeModal title={"Edit — " + listing.title} onClose={close} returnFocus={returnFocus}>
      <fieldset disabled={saving} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>
        <HostPricingPanel value={pricingOptions} onChange={value=>{setPricingOptions(value);setErr("");}} disabled={saving} />
        <label htmlFor={`edit-pause-${listing.rawId}`} className="ps-tap-target" style={{display:"flex",alignItems:"center",gap:10,color:C.navy}}>
          <input id={`edit-pause-${listing.rawId}`} type="checkbox" checked={paused} disabled={saving} onChange={event=>setPaused(event.target.checked)} />Pause this listing
        </label>
        <p style={{fontSize:12,color:C.muted,margin:0}}>Pausing stops new reservations and additional time. Existing reservations and checkouts already in progress keep their booked times. Uncheck to resume using your saved schedule.</p>
        <ListingAvailabilityEditor value={availability} onChange={setAvailability} paused={paused} disabled={saving} C={C} />

        <label htmlFor={`edit-title-${listing.rawId}`} style={{fontSize:12,color:C.navy,fontWeight:600}}>Listing title
          <input id={`edit-title-${listing.rawId}`} value={title} disabled={saving} maxLength={200} onChange={event=>setTitle(event.target.value)} style={{width:"100%",minHeight:44,boxSizing:"border-box"}} />
        </label>

        <div>
          <label style={{ fontSize: 12, color: C.muted, fontWeight: 600, display: "block", marginBottom: 5 }}>Description</label>
          <textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Anything useful for drivers to know…"
            style={{ width: "100%", border: "1.5px solid " + C.concrete, borderRadius: 8, padding: "10px 14px", fontSize: 14, color: C.navy, outline: "none", boxSizing: "border-box", fontFamily: "'Poppins', sans-serif", resize: "vertical", minHeight: 70 }} />
        </div>

        <div>
          <label style={{ fontSize: 12, color: C.muted, fontWeight: 600, display: "block", marginBottom: 8 }}>Features</label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {[...new Set([...LISTING_FEATURE_OPTIONS,...features])].map(f => {
              const on = features.includes(f);
              return (
                <button key={f} type="button" aria-pressed={on} disabled={saving} onClick={() => toggleFeature(f)} style={{
                  background: on ? C.moss : C.warmWhite, color: on ? C.white : C.navy,
                  border: "1.5px solid " + (on ? C.moss : C.concrete), borderRadius: 20, padding: "6px 14px",
                  fontSize: 12, fontWeight: 700, cursor: "pointer",
                }}>{on ? "✓ " : ""}{f}</button>
              );
            })}
          </div>
        </div>

        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <label style={{ fontSize: 12, color: C.muted, fontWeight: 600 }}>How many spots does your driveway have?</label>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button onClick={() => changeTotal(totalSpots - 1)} style={{ width: 26, height: 26, borderRadius: "50%", border: "1.5px solid " + C.concrete, background: C.white, cursor: "pointer", fontWeight: 700, color: C.navy }}>–</button>
              <span style={{ fontWeight: 800, color: C.navy, fontSize: 14, minWidth: 14, textAlign: "center" }}>{totalSpots}</span>
              <button onClick={() => changeTotal(totalSpots + 1)} style={{ width: 26, height: 26, borderRadius: "50%", border: "1.5px solid " + C.concrete, background: C.white, cursor: "pointer", fontWeight: 700, color: C.navy }}>+</button>
            </div>
          </div>
          <p style={{ fontSize: 11, color: C.muted, margin: "0 0 8px" }}>Tap a spot below to mark it for rent or keep it private.</p>
          <DrivewaySpotMap total={totalSpots} selected={selectedSpots} onToggle={toggleSpotAt} />
          <div style={{ fontSize: 12, color: C.navy, fontWeight: 700, textAlign: "center", marginTop: 8 }}>
            {selectedSpots.filter(Boolean).length} of {totalSpots} marked for rent
          </div>
        </div>

        {err && <div role="alert" style={{ background: C.redLight, color: C.red, fontSize: 12, fontWeight: 600, padding: "8px 12px", borderRadius: 8 }}>{err}</div>}

        <Btn variant="amber" full onClick={save} disabled={saving}>{saving ? "Saving…" : "Save changes"}</Btn>
      </fieldset>
    </Modal>
  );
}

// ─── Transactions (shared by HostDashboard's earnings card + the full
// Transactions tab) ─────────────────────────────────────────────────────────
// Single hook, single fetch pattern — same auth approach as
// ExtendSessionModal's payWithStripe() call (current Supabase JWT, refresh
// if needed). Each caller does its own fetch rather than sharing state
// across components; fine at this scale, worth revisiting with a shared
// cache/context if this page gets hit often enough to matter.
function useTransactions(user) {
  const emptyData = () => ({ spent: [], earned: [], payouts: [], payoutsUnavailable: false });
  const [reloadRevision, setReloadRevision] = useState(0);
  // A fresh scope for each identity interval also covers A -> B -> A.
  // Mask old rows during render, before effect cleanup/reset can run. The
  // Host earnings card uses this hook without remounting its parent.
  const scope = useMemo(() => ({ userId: user?.id || null, retrying: false, active: false }), [user?.id, reloadRevision]);
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const [snapshot, setSnapshot] = useState(() => ({ scope, data: emptyData(), loading: Boolean(scope.userId), error: "" }));

  useEffect(() => {
    setSnapshot({ scope, data: emptyData(), loading: Boolean(scope.userId), error: "" });
    if (!scope.userId) return;
    scope.active = true;
    const controller = new AbortController();
    let active = true;
    const isCurrent = () => active && currentScope.current === scope;

    (async () => {
      try {
        let { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (!isCurrent()) return;
        let session = sessionData?.session;
        if (session?.user?.id && session.user.id !== scope.userId) {
          throw new Error("Your account changed. Please sign in again to load transactions.");
        }
        if (sessionError || !session?.access_token) {
          const { data: refreshedData, error: refreshError } = await supabase.auth.refreshSession();
          if (!isCurrent()) return;
          if (refreshError) throw refreshError;
          session = refreshedData?.session;
        }
        if (!session?.access_token || session.user?.id !== scope.userId) {
          throw new Error("Your account changed or session expired. Please sign in again to load transactions.");
        }

        const res = await fetch("/api/transactions", {
          headers: { Authorization: `Bearer ${session.access_token}` },
          signal: controller.signal,
          cache: "no-store",
        });
        const json = await res.json().catch(() => ({}));
        if (!isCurrent()) return;
        if (!res.ok) throw new Error(json?.error || "Couldn't load transactions.");
        if (![json?.spent, json?.earned, json?.payouts].every(Array.isArray)) throw new Error("Couldn't load transactions. Please try again.");
        setSnapshot({ scope, data: { spent: json.spent, earned: json.earned, payouts: json.payouts, payoutsUnavailable: Boolean(json.payoutsUnavailable) }, loading: false, error: "" });
      } catch (err) {
        if (isCurrent()) setSnapshot({ scope, data: emptyData(), loading: false, error: err?.message || "Couldn't load transactions." });
      }
    })();

    return () => { active = false; scope.active = false; controller.abort(); };
  }, [scope]);

  const visible = snapshot.scope === scope ? snapshot : { data: emptyData(), loading: Boolean(scope.userId), error: "" };
  const retry = () => {
    if (currentScope.current !== scope || !scope.active || scope.retrying || !scope.userId || visible.loading || !visible.error) return;
    scope.retrying = true;
    setReloadRevision(value => value + 1);
  };
  return { ...visible, retry };
}

// Maps the real statuses your backend actually uses (bookings.status /
// booking_extensions.status / Stripe payout status) to a label + color —
// replaces the old MyBookingsView pattern of collapsing everything that
// isn't "confirmed" or "completed" into a generic "Cancelled".
function transactionStatusLabel(status) {
  switch (status) {
    case "confirmed": return { label: "Paid", color: C.moss };
    case "completed": return { label: "Completed", color: C.moss };
    case "payment_failed": return { label: "Failed", color: C.red };
    case "refunded": return { label: "Refunded", color: C.muted };
    case "refund_pending": return { label: "Refund pending", color: C.amber };
    case "partially_refunded": return { label: "Partially refunded", color: C.amber };
    case "disputed": return { label: "Disputed", color: C.red };
    case "paid": return { label: "Paid out", color: C.moss };
    case "pending": return { label: "Pending", color: C.amber };
    case "in_transit": return { label: "In transit", color: C.amber };
    case "failed": return { label: "Failed", color: C.red };
    case "canceled": return { label: "Canceled", color: C.muted };
    default: return { label: status || "Unknown", color: C.muted };
  }
}

function money(n) {
  return "$" + Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// ─── Transactions tab — full history for both what you've spent and, if
// you host any listings, what you've earned and been paid out. ────────────
function TransactionsView({ user, onManageRefunds }) {
  const { data, loading, error, retry } = useTransactions(user);
  const [section, setSection] = useState("spent"); // "spent" | "earned" | "payouts"

  const sections = user?.role === "driver" ? ["spent"] : ["spent", "earned", "payouts"];
  const sectionLabels = { spent: "Booking charges (CAD)", earned: "What you've earned", payouts: "Payouts" };

  const rows = section === "spent" ? data.spent : section === "earned" ? data.earned : [];

  return (
    <div style={{ padding: "24px 20px", fontFamily: "'Poppins', sans-serif", maxWidth: 640, margin: "0 auto" }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 20 }}>
        <h2 style={{ fontFamily: "'Poppins', sans-serif", color: C.navy, fontSize: 22, margin: 0 }}>Transactions</h2>
        {(user?.role === "host" || user?.isParkShareStaff) && onManageRefunds && <button type="button" onClick={onManageRefunds} style={{ minHeight: 44, padding: "10px 16px", border: "2px solid " + C.navy, borderRadius: 8, background: C.navy, color: C.white, fontWeight: 700, cursor: "pointer" }}>Manage refunds</button>}
      </div>

      <div role="tablist" aria-label="Transaction categories" style={{ display: "flex", gap: 8, marginBottom: 18 }}>
          {sections.map(s => (
            <button type="button" role="tab" aria-selected={section === s} key={s} onClick={() => setSection(s)} style={{
              flex: 1, padding: "9px 10px", borderRadius: 8, cursor: "pointer",
              border: section === s ? "2px solid " + C.amber : "1.5px solid " + C.concrete,
              background: section === s ? C.amberLight : C.white,
              fontWeight: 700, fontSize: 12, color: C.navy,
            }}>
              {sectionLabels[s]}
            </button>
          ))}
      </div>

      {section === "spent" && <p style={{ fontSize: 12, color: C.muted }}>Booking totals and refunds are recorded in CAD. For an earlier checkout converted by Stripe, use the Stripe receipt for the amount and currency charged to your payment method.</p>}
      {loading && <p role="status" style={{ fontSize: 13, color: C.muted }}>Loading…</p>}
      {error && <div role="alert" style={{ fontSize: 13, color: C.red }}>
        <p>{error}</p>
        <button type="button" onClick={retry} style={{ minHeight: 44, padding: "8px 12px", border: "1px solid " + C.navy, borderRadius: 8, background: C.white, color: C.navy, fontWeight: 600, cursor: "pointer" }}>Retry transactions</button>
      </div>}

      {!loading && !error && section !== "payouts" && rows.length === 0 && (
        <div style={{ fontSize: 13, color: C.muted }}>
          <p>Nothing here yet.</p>
          {user?.role === "driver" && <FindParkingLink />}
        </div>
      )}

      {!loading && !error && section !== "payouts" && rows.map(t => {
        const dates = section === "spent" ? transactionDateDetails(t) : null;
        const presentation = hostTransactionPresentation(t);
        const st = section === "earned" ? { label: presentation.label, color: presentation.isIncome ? C.moss : C.muted } : transactionStatusLabel(t.status);
        const amount = section === "earned" ? t.earningsState === "needs_review" ? null : hostEarningsContribution(t) : t.amount;
        return (
          <div key={t.id} style={{ background: C.white, border: "1px solid " + C.concrete, borderRadius: 12, padding: "14px 16px", marginBottom: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div style={{ fontWeight: 700, color: C.navy, fontSize: 14 }}>{t.description}</div>
                {t.address && <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>📍 {t.address}</div>}
                {dates ? <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>
                  <div>{dates.parking}</div>
                  <div>{dates.paid}</div>
                  <div>{dates.zone}{t.spotLabel ? ` · Spot ${t.spotLabel}` : ""}</div>
                  <div>Booking #PK-{t.bookingId}</div>
                </div> : <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>{new Date(t.date).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}{t.spotLabel ? ` · Spot ${t.spotLabel}` : ""}</div>}
              </div>
              <div style={{ textAlign: "right" }}>
                <Badge color={st.color}>{st.label}</Badge>
                <div style={{ fontWeight: 800, fontSize: 16, color: C.navy, marginTop: 6 }}>{amount == null ? "Under review" : `${money(amount)} CAD`}</div>
                {section === "spent" && t.refundedAmount != null && (
                  <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>
                    {money(t.refundedAmount)} CAD refunded{t.refundPendingAmount > 0 && <> · {money(t.refundPendingAmount)} CAD refund pending</>}
                  </div>
                )}
              </div>
            </div>
            {section === "earned" && (
              <div style={{ fontSize: 10, color: C.muted, marginTop: 8, paddingTop: 8, borderTop: "1px solid " + C.concrete }}>
                {t.earningsState === "needs_review" ? "The remaining amount is awaiting review and is excluded from earnings totals." : <>
                  {money(t.gross)} CAD charged − {money(t.refundedAmount || 0)} CAD refunded − {money(t.platformFee)} CAD retained platform fee = {money(amount)} CAD before Stripe processing fees
                  {t.approximateFeeSplit ? " (fee estimated)" : ""}
                  {t.refundPendingAmount > 0 && <> · {money(t.refundPendingAmount)} CAD refund pending</>}
                </>}
              </div>
            )}
          </div>
        );
      })}

      {!loading && !error && section === "payouts" && data.payoutsUnavailable && (
        <p role="status" style={{ fontSize: 13, color: C.muted }}>Payout history is temporarily unavailable. Your recorded transactions are still available.</p>
      )}
      {!loading && !error && section === "payouts" && !data.payoutsUnavailable && data.payouts.length === 0 && (
        <p style={{ fontSize: 13, color: C.muted }}>No payouts yet.</p>
      )}
      {!loading && !error && section === "payouts" && data.payouts.map(p => {
        const st = transactionStatusLabel(p.status);
        return (
          <div key={p.id} style={{ background: C.white, border: "1px solid " + C.concrete, borderRadius: 12, padding: "14px 16px", marginBottom: 10, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <div style={{ fontWeight: 700, color: C.navy, fontSize: 14 }}>Payout</div>
              <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>Arrives {new Date(p.arrivalDate).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</div>
            </div>
            <div style={{ textAlign: "right" }}>
              <Badge color={st.color}>{st.label}</Badge>
              <div style={{ fontWeight: 800, fontSize: 16, color: C.navy, marginTop: 6 }}>{money(p.amount)}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ListingDeletionDialog({ title, busy, onClose, onConfirm }) {
  const [acknowledged, setAcknowledged] = useState(false);
  return <Modal nativeModal title="Delete parking listing?" onClose={onClose}>
    <p style={{ color: C.navy, lineHeight: 1.5 }}>Delete <strong>{title}</strong> from MyParkShare?</p>
    <label style={{ display: "flex", alignItems: "center", gap: 10, color: C.navy, margin: "18px 0" }}>
      <input type="checkbox" checked={acknowledged} disabled={busy} onChange={event => setAcknowledged(event.target.checked)} />
      <span>I want to delete this listing.</span>
    </label>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 16 }}>
      <button type="button" onClick={onClose} disabled={busy} style={{ minHeight: 44, padding: "10px 18px", border: 0, borderRadius: 8, background: C.concrete, color: C.navy, fontWeight: 700, cursor: "pointer" }}>Keep listing</button>
      <button type="button" disabled={!acknowledged || busy} onClick={() => {
        if (acknowledged && !busy) onConfirm();
      }} style={{ minHeight: 44, padding: "10px 18px", border: 0, borderRadius: 8, background: C.red, color: C.white, fontWeight: 700, opacity: !acknowledged || busy ? 0.5 : 1, cursor: !acknowledged || busy ? "default" : "pointer" }}>{busy ? "Deleting…" : "Delete listing"}</button>
    </div>
  </Modal>;
}

function useHostListingDeletion(user, onDeleted, onNotice = null) {
  const accountId = user?.id || null;
  const [context, setContext] = useState(() => ({ accountId, request: null }));
  let current = context;
  if (context.accountId !== accountId) {
    if (context.request) context.request.token.active = false;
    current = { accountId, request: null };
    setContext(current);
  }
  const latest = useRef(current);
  latest.current = current;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (latest.current.request) latest.current.request.token.active = false;
    };
  }, []);
  const isCurrent = token => mounted.current && token?.active && latest.current.accountId === accountId && latest.current.request?.token === token;
  const replace = next => { latest.current = next; setContext(next); };
  const open = listing => {
    if (!mounted.current || latest.current !== current || !accountId || !validId(listing?.rawId) || !listing?.id || current.request?.token.pending) return;
    if (current.request) current.request.token.active = false;
    // A delete confirmation needs IDs only, never a mutable private listing.
    replace({ accountId, request: { rawId: listing.rawId, displayId: listing.id, token: { active: true, pending: false } } });
  };
  const close = () => {
    const token = current.request?.token;
    if (!isCurrent(token) || token.pending) return;
    token.active = false;
    replace({ ...latest.current, request: null });
  };
  const confirm = async () => {
    const request = current.request, token = request?.token;
    if (!isCurrent(token) || token.pending) return;
    token.pending = true;
    replace({ ...latest.current });
    try {
      const result = await deleteHostListing(supabase, { listingId: request.rawId, hostId: accountId, isContextCurrent: () => isCurrent(token) });
      if (!isCurrent(token) || result.obsolete) return;
      if (!result.ok) {
        if (result.unavailable) onDeleted(request.displayId);
        if (onNotice) onNotice(result.message, !result.unavailable); else alert(result.message);
        return;
      }
      onDeleted(request.displayId);
      const message = result.photoCleanupPending ? "Listing deleted. Photo cleanup is queued and will retry automatically." : "Listing deleted.";
      if (onNotice) onNotice(message, false); else if (result.photoCleanupPending) alert(message);
    } finally {
      token.pending = false;
      if (isCurrent(token)) {
        token.active = false;
        replace({ ...latest.current, request: null });
      }
    }
  };
  return { confirmDeleteId: current.request?.displayId || null,
    deletingId: current.request?.token.pending ? current.request.displayId : null, open, close, confirm };
}

async function persistHostListingEdit(updated, accountId, isContextCurrent = () => false) {
  const pricing=listingPricingWrite(updated);
  if (!accountId || !validId(updated?.rawId)) throw new Error("Reopen this listing while signed in as its Host.");
  if (!isContextCurrent()) return null;
  if (typeof updated.title === "string" && (!updated.title.trim() || updated.title.trim().length > 200)) throw new Error("Enter a driveway title of at most 200 characters.");
  if (updated.availability) {const error=listingScheduleError(updated.availability,updated.timeZone,updated.is_paused === true); if(error)throw new Error(error);}
  // Capture the exact editable payload before waiting for authentication.
  const changes = structuredClone({ ...pricing, description: updated.description,
    features: updated.features, spots: updated.spots, spaces: updated.spaces,
    ...(typeof updated.title === "string" ? {title: updated.title.trim()} : {}),
    ...(typeof updated.is_paused === "boolean" ? {is_paused: updated.is_paused} : {}),
    ...(updated.availability ? {availability: updated.availability} : {}) });
  const listingId = updated.rawId;
  const { data: authData, error: authError } = await supabase.auth.getSession();
  if (!isContextCurrent()) return null;
  if (authError || !authData?.session?.access_token || authData.session.user?.id !== accountId) {
    throw new Error("Your account changed or expired. Sign in and reopen this listing as its Host.");
  }
  if (!isContextCurrent()) return null;
  const { data: updatedRow, error } = await supabase.from("listings").update(changes)
    .eq("id", listingId).eq("host_id", accountId)
    .select("id,title,price,pricing_tariff,description,features,spots,spaces,availability,is_paused").maybeSingle();
  if (!isContextCurrent()) return null;
  if (error) throw new Error("Couldn't confirm saved changes. Refresh your listing before retrying.");
  let data = updatedRow;
  if (!data) {
    // HTTP success without a representation cannot prove whether a write
    // matched. Read once under the same owner; never replay the mutation.
    const verified = await supabase.from("listings").select("id,title,price,pricing_tariff,description,features,spots,spaces,availability,is_paused")
      .eq("id", listingId).eq("host_id", accountId).maybeSingle();
    if (!isContextCurrent()) return null;
    const {data: latestAuth, error: latestAuthError} = await supabase.auth.getSession();
    if (!isContextCurrent()) return null;
    if (latestAuthError || !latestAuth?.session?.access_token || latestAuth.session.user?.id !== accountId) throw new Error("Your account changed or expired. Sign in and reopen this listing as its Host.");
    if (verified.error) throw new Error("Couldn't confirm saved changes. Refresh your listing before retrying.");
    if (!verified.data) {
      const missing = new Error("This listing is no longer available. It may already have been deleted.");
      missing.code = "listing_not_available";
      throw missing;
    }
    if (!listingEditMatches(verified.data, changes)) throw new Error("Couldn't confirm saved changes. Refresh your listing before retrying.");
    data = verified.data;
  }
  if (String(data.id) !== String(listingId)) throw new Error("Couldn't confirm saved changes. Refresh your listing before retrying.");
  if (!listingSettingsMatch(data, changes)) throw new Error("Couldn't confirm saved changes. Refresh your listing before retrying.");
  const savedRate = validateHourlyRate(data.price);
  if (!savedRate.valid || !Number.isInteger(Number(data.spaces)) || Number(data.spaces) < 1 || !Array.isArray(data.features || []) || !Array.isArray(data.spots || [])) {
    throw new Error("Couldn't confirm saved changes. Refresh your listing before retrying.");
  }
  return { price: savedRate.value, pricing_tariff:data.pricing_tariff, pricingTariff:data.pricing_tariff, description: data.description || "", features: data.features || [], spots: data.spots || [], spaces: Number(data.spaces),
    ...(typeof data.title === "string" ? {title:data.title} : {}),
    ...(typeof data.is_paused === "boolean" ? {is_paused:data.is_paused,active:!data.is_paused} : {}),
    ...(data.availability ? {availability:data.availability} : {}) };
}

function useHostListingEdit(user, onSaved, onUnavailable = null) {
  const accountId = user?.id || null;
  const [context, setContext] = useState(() => ({ accountId, request: null, revision: 0 }));
  let current = context;
  if (context.accountId !== accountId) {
    if (context.request) context.request.token.active = false;
    current = { accountId, request: null, revision: context.revision + 1 };
    setContext(current);
  }
  const latest = useRef(current);
  latest.current = current;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; if (latest.current.request) latest.current.request.token.active = false; };
  }, []);
  const token = current.request?.token;
  const isCurrent = () => mounted.current && token?.active && latest.current.accountId === accountId && latest.current.request?.token === token;
  const replace = next => { latest.current = next; setContext(next); };
  const open = listing => {
    if (!mounted.current || latest.current !== current || !accountId || !validId(listing?.rawId)) return;
    const snapshot = structuredClone({ id: listing.id, rawId: listing.rawId, title: listing.title, price: listing.price, pricing_tariff:listing.pricing_tariff || listing.pricingTariff,
      description: listing.description || "", features: listing.features || [], spots: listing.spots || [], spaces: listing.spaces || 1,
      availability: listing.availability, timeZone: listing.timeZone, is_paused: listing.is_paused === true });
    if (current.request) current.request.token.active = false;
    replace({ accountId, request: { listing: snapshot, token: { active: true, pending: false } }, revision: current.revision + 1 });
  };
  const close = () => {
    if (!isCurrent()) return;
    token.active = false;
    replace({ ...latest.current, request: null, revision: latest.current.revision + 1 });
  };
  const save = async updated => {
    if (!isCurrent() || token.pending) return false;
    const request = current.request;
    if (String(updated?.rawId) !== String(request.listing.rawId)) throw new Error("Reopen the selected listing before saving.");
    token.pending = true;
    try {
      const saved = await persistHostListingEdit({...updated, timeZone:request.listing.timeZone}, accountId, isCurrent);
      if (!isCurrent() || !saved) return false;
      onSaved(request.listing.id, saved);
      token.active = false;
      replace({ ...latest.current, request: null, revision: latest.current.revision + 1 });
      return true;
    } catch (error) {
      if (isCurrent() && error?.code === "listing_not_available" && onUnavailable) {
        onUnavailable(request.listing.id, error.message);
        token.active = false;
        replace({ ...latest.current, request: null, revision: latest.current.revision + 1 });
      } else if (isCurrent()) throw error;
      return false;
    } finally {
      token.pending = false;
    }
  };
  return { listing: current.request?.listing || null, requestKey: current.revision, open, close, save, isCurrent };
}

function HostDashboard({ user, setTab }) {
  const listingJournal = useMemo(() => createHostListingJournal(user?.id), [user?.id]);
  const [listingNotice, setListingNotice] = useState(null);
  const showListingNotice = (message, error = false) => setListingNotice({accountId: user?.id, message, error});
  const listingFeedback = listingNotice?.accountId === user?.id ? listingNotice : null;
  const [dbListings, setDbListings] = useState([]);
  const [dbBookings, setDbBookings] = useState([]);
  const [hostLoading, setHostLoading] = useState(true);
  const [hostError, setHostError] = useState("");
  const [dashboardReload, setDashboardReload] = useState(0);
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const [hostReviews, setHostReviews] = useState([]);

  // ─── Stripe Connect payout status ────────────────────────────────────────
  // The authenticated API checks the current Host's connected account.
  const [stripeStatus, setStripeStatus] = useState({ loading: true, accountId: null, chargesEnabled: false, payoutsEnabled: false });
  const [connectError, setConnectError] = useState("");
  const [connecting, setConnecting] = useState(false);
  const onboardingAttempt = useRef(null);

  useEffect(() => {
    const invalidateAttempt = () => {
      if (onboardingAttempt.current) onboardingAttempt.current.active = false;
      onboardingAttempt.current = null;
    };
    const restoreDashboard = event => {
      if (!event.persisted) return;
      // Back from Stripe can restore this component without remounting it.
      // Discard the old link request and recheck status before another attempt.
      invalidateAttempt();
      setConnecting(false);
      setConnectError("");
      setDashboardReload(value => value + 1);
    };
    window.addEventListener("pagehide", invalidateAttempt);
    window.addEventListener("pageshow", restoreDashboard);
    return () => {
      window.removeEventListener("pagehide", invalidateAttempt);
      window.removeEventListener("pageshow", restoreDashboard);
      invalidateAttempt();
    };
  }, [user?.id]);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setStripeStatus({ loading: true, accountId: null, chargesEnabled: false, payoutsEnabled: false });
    setConnectError("");
    if (!user?.id) return () => { active = false; controller.abort(); };
    (async () => {
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (!active) return;
      const session = sessionData?.session;
      if (sessionError || !session?.access_token || session.user?.id !== user.id) throw new Error("Your account changed or session expired. Please sign in again to check payout status.");
      const res = await fetch("/api/connect-status", { headers: { Authorization: `Bearer ${session.access_token}` }, signal: controller.signal, cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!active) return;
      if (!res.ok) throw new Error(data?.error || "Couldn't refresh Stripe status.");
      if (![data?.connected, data?.chargesEnabled, data?.payoutsEnabled].every(value => typeof value === "boolean")) throw new Error("Couldn't refresh Stripe status. Please try again.");
      setStripeStatus({
        loading: false,
        accountId: data.connected ? "connected" : null,
        chargesEnabled: !!data.chargesEnabled,
        payoutsEnabled: !!data.payoutsEnabled,
      });
    } catch (error) {
      if (active) {
        setStripeStatus({ loading: false, unavailable: true, accountId: null, chargesEnabled: false, payoutsEnabled: false });
        setConnectError(error?.message || "Couldn't refresh Stripe status.");
      }
    }
    })();
    return () => { active = false; controller.abort(); };
  }, [user?.id, dashboardReload]);

  const connectStripe = async () => {
    if (!user?.id || onboardingAttempt.current) return;
    const attempt = { active: true };
    onboardingAttempt.current = attempt;
    const isCurrent = () => attempt.active && onboardingAttempt.current === attempt;
    let redirecting = false;
    setConnectError("");
    setConnecting(true);

    try {
      // Stripe onboarding is protected by the same Supabase JWT used for
      // checkout. Refresh once if the locally stored session is stale.
      let { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (!isCurrent()) return;
      let session = sessionData?.session;
      if (session?.user?.id && session.user.id !== user.id) throw new Error("Your account changed. Please sign in again to set up payouts.");

      if (sessionError || !session?.access_token) {
        const { data: refreshedData, error: refreshError } = await supabase.auth.refreshSession();
        if (!isCurrent()) return;
        if (refreshError) throw refreshError;
        session = refreshedData?.session;
      }

      if (!session?.access_token || session.user?.id !== user.id) {
        throw new Error("Your session is invalid or expired. Please sign in again.");
      }

      const res = await fetch("/api/connect-onboarding", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({}),
      });

      let data = {};
      try {
        data = await res.json();
      } catch {
        // Use the fallback message below when the API returns no JSON body.
      }
      if (!isCurrent()) return;

      if (res.status === 401) {
        throw new Error("Your session is invalid or expired. Please sign in again.");
      }
      if (!res.ok) throw new Error(data?.error || "Couldn't start Stripe onboarding.");
      if (!data?.url) throw new Error("Stripe did not return an onboarding link.");

      // A session can change while Stripe creates the link, before React
      // receives the cross-tab auth update. Recheck before navigating away.
      const { data: latestData, error: latestError } = await supabase.auth.getSession();
      if (!isCurrent()) return;
      if (latestError || latestData?.session?.user?.id !== user.id || !latestData.session.access_token) throw new Error("Your account changed. Please sign in again to set up payouts.");

      window.location.assign(data.url);
      redirecting = true;
    } catch (err) {
      if (isCurrent()) setConnectError(err?.message || "Couldn't start Stripe onboarding.");
    } finally {
      if (isCurrent() && !redirecting) {
        onboardingAttempt.current = null;
        setConnecting(false);
      }
    }
  };

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const listingReadVersion = listingJournal.version;
    setDbListings([]);
    setDbBookings([]);
    setHostReviews([]);
    setHostError("");
    setHostLoading(Boolean(user?.id));
    if (!user?.id) return () => { active = false; controller.abort(); };
    (async () => {
      try {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (!active) return;
        const session = sessionData?.session;
        if (sessionError || !session?.access_token || session.user?.id !== user.id) throw new Error("Your account changed or session expired. Please sign in again to load your dashboard.");
        const response = await fetch("/api/account-bookings?view=host", {
          headers: { Authorization: `Bearer ${session.access_token}` },
          signal: controller.signal, cache: "no-store",
        });
        const payload = await response.json().catch(() => ({}));
        if (!active) return;
        if (!response.ok) throw new Error(payload?.error || "Couldn't load your dashboard.");
        if (![payload?.listings, payload?.bookings, payload?.reviews].every(Array.isArray)) throw new Error("Couldn't load your dashboard. Please try again.");
        const data = payload.listings;
        setDbListings(
          listingJournal.reconcile(data.map(row => ({
            id: "db-" + row.id,
            rawId: row.id,
            title: row.title,
            address: row.address,
            price: Number(row.price),
            pricing_tariff:row.pricing_tariff, pricingTariff:row.pricing_tariff,
            active: row.is_paused !== true,
            is_paused: row.is_paused === true,
            availability: row.availability,
            timeZone: row.time_zone,
            earnings: 0,
            bookings: 0,
            rating: 5,
            img: "🏠",
            description: row.description || "",
            features: row.features || [],
            spaces: row.spaces || 1,
            spots: row.spots || [],
          })), listingReadVersion)
        );
        const listingIds = data.map(row => row.id);
        if (listingIds.length === 0) {
          setHostReviews([]);
          return;
        }

        const listingTitles = Object.fromEntries(data.map(row => [row.id, row.title]));
        await Promise.resolve({ data: payload.reviews, error: null })
          .then(({ data: reviewRows, error: reviewError }) => {
            if (!active || reviewError || !reviewRows) return;
            setHostReviews(reviewRows.map(row => ({
              id: row.id,
              listing: listingTitles[row.listing_id] || "Listing",
              user: row.profiles?.name || "Driver",
              rating: Number(row.rating || 0),
              text: row.text || "",
              createdAt: row.created_at,
            })));
          });

        await Promise.resolve({ data: payload.bookings, error: null })
          .then(({ data: bookingRows, error: bookingErr }) => {
            if (!active || bookingErr || !bookingRows) return;
            const now = Date.now();
            setDbBookings(
              bookingRows.map(row => {
                const window = clientBookingWindow(row);
                const cancelled = ["cancelled", "canceled", "refunded", "payment_failed"].includes(String(row.status).toLowerCase());
                const completed = !cancelled && (row.status === "completed" || window.end.getTime() <= now);
                const active = !cancelled && !completed && window.start.getTime() <= now && now < window.end.getTime();
                const refundInFlight = Number(row.refund_pending_amount) > 0 || ["pending", "requires_action"].includes(String(row.refund_status || "").toLowerCase());
                const refundPending = Boolean(row.cancellation_requested_at) && (refundInFlight || row.refund_total_amount == null && row.refund_status === "succeeded");
                const refundReviewRequired = Number(row.refund_total_amount) > 0 && Number(row.refund_total_amount) < Number(row.total) || !row.cancellation_requested_at && refundInFlight;
                const scheduled = Boolean(String(row.booking_date || "").match(/^\d{4}-\d{2}-\d{2}/) && row.start_hour !== null && row.start_hour !== undefined && row.start_hour !== "");
                const display = clientBookingDisplay(window.start, scheduled, window.end, row.property_time_zone);
                return {
                  id: "db-" + row.id,
                  rawId: row.id,
                  listing: row.listings?.title || "Listing",
                  listingDetails: {
                    id: "db-" + row.listing_id,
                    title: row.listings?.title || "Driveway",
                    address: row.listings?.address || "",
                    img: "🏠",
                    photos: [],
                    lat: row.listings?.lat,
                    lng: row.listings?.lng,
                    spots: row.listings?.spots || [],
                    spaces: row.listings?.spaces || 1,
                  },
                  spotLabel: row.spot_label || "",
                  driver: row.profiles?.name || "Renter",
                  vehicle: {
                    vehicleType: row.vehicle_type || "",
                    vehicleMake: row.vehicle_make || "",
                    vehicleModel: row.vehicle_model || "",
                    vehicleColour: row.vehicle_colour || "",
                    licensePlate: row.license_plate || "",
                  },
                  event: bookingEventFromRow(row),
                  date: display.date,
                  endDate: display.endDate,
                  pricingSummary: bookingPricingSummary(row),
                  startTime: display.startTime,
                  endTime: display.endTime,
                  timeZoneLabel: display.timeZoneLabel,
                  duration: row.hours + " hr" + (row.hours === 1 ? "" : "s"),
                  bookingStart: window.start.toISOString(),
                  bookingEnd: window.end.toISOString(),
                  bookingIsScheduled: scheduled,
                  cancellationPolicyVersion: row.cancellation_policy_version || null,
                  // Host cancellation is allowed strictly before the start.
                  cancellationDeadline: window.start.getTime() - 1,
                  total: row.charged_total ?? row.total,
                  status: cancelled ? "Cancelled" : refundPending ? "Cancellation pending" : completed ? "Completed" : active ? "Active" : "Upcoming",
                  refundReviewRequired,
                  canCancel: !(Number(row.refund_total_amount) > 0) && !refundInFlight && !cancelled && !completed && window.start.getTime() > now,
                };
              })
            );
            const counts = bookingRows.reduce((acc, row) => {
              acc[row.listing_id] = (acc[row.listing_id] || 0) + 1;
              return acc;
            }, {});
            setDbListings(prev => prev.map(listing => ({ ...listing, bookings: counts[listing.rawId] || 0 })));
          });
        if (!active) return;
        // Load authorized Host photographs with bearer-token access.
        for (const listingRow of data) {
          fetchPrivateCoverDataUrl(listingRow.id, null, session.access_token, controller.signal)
            .then(image => {
              if (!active || !image) return;
              setDbListings(prev => prev.map(l => l.rawId === listingRow.id ? { ...l, img: image } : l));
              setDbBookings(prev => prev.map(b => b.listingDetails?.id === "db-" + listingRow.id
                ? { ...b, listingDetails: { ...b.listingDetails, img: image } } : b));
            }).catch(() => {});
        }

      } catch (error) {
        if (active) {
          setDbListings([]); setDbBookings([]); setHostReviews([]);
          setHostError(error?.message || "Couldn't load your dashboard.");
        }
      } finally {
        if (active) setHostLoading(false);
      }
    })();
    return () => { active = false; controller.abort(); };
  }, [user?.id, dashboardReload]);

  const myListings = dbListings;
  // Only future and currently active reservations belong in this card.
  // Completed/cancelled reservations stay findable in history, while only
  // current reservations contribute to the Upcoming count.
  const bookingsWithStatus = dbBookings
    .map(booking => ({
      ...booking,
      displayStatus: getBookingDisplayStatus(booking.status, booking.bookingStart, booking.bookingEnd, currentTime),
    }));
  const upcomingBookings = bookingsWithStatus
    .filter(booking => booking.displayStatus === "Upcoming" || booking.displayStatus === "Active" || booking.displayStatus === "Cancellation pending");
  const bookingHistory = bookingsWithStatus
    .filter(booking => booking.displayStatus === "Completed" || booking.displayStatus === "Cancelled");
  const [bookingView, setBookingView] = useState("upcoming");
  const visibleBookings = bookingView === "history" ? bookingHistory : upcomingBookings;
  const [showAllListings, setShowAllListings] = useState(false);
  const [showAllBookings, setShowAllBookings] = useState(false);
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [listingActionId, setListingActionId] = useState(null);
  const listingActionButtons = useRef(new Map());
  const [bookingActionId, setBookingActionId] = useState(null);

  const { deletingId, confirmDeleteId, open: openListingDeletion, close: closeListingDeletion,
    confirm: deleteListing } = useHostListingDeletion(user, displayId => {
      listingJournal.remove(displayId);
      setDbListings(prev => prev.filter(l => l.id !== displayId));
    }, showListingNotice);

  const { listing: editingListing, requestKey: editingKey, open: openListingEdit, close: closeListingEdit,
    save: saveListingEdit, isCurrent: isListingEditCurrent } = useHostListingEdit(user, (displayId, saved) => {
      listingJournal.save(displayId, saved);
      setDbListings(prev => prev.map(l => l.id === displayId ? { ...l, ...saved } : l));
      showListingNotice("Listing changes saved.");
    }, (displayId, message) => {
      listingJournal.hide(displayId);
      setDbListings(prev => prev.filter(l => l.id !== displayId));
      showListingNotice(message);
    });

  const { target: cancelTarget, busy: cancelBusy, error: cancelError, notice: cancelNotice,
    requestKey: cancellationKey, open: openCancellation, close: closeCancellation,
    confirm: cancelHostBooking } = useBookingCancellation(user, "Cancelled by Host", (bookingId, result) => {
      if (result.reviewRequired) return;
      const nextStatus = result.bookingStatus === "refunded" ? "Cancelled" : "Cancellation pending";
      setDbBookings(prev => prev.map(b => b.rawId === bookingId ? { ...b, status: nextStatus, canCancel: result.reviewRequired ? b.canCancel : false } : b));
    });
  const { data: txData, loading: txLoading, error: txError, retry: retryTransactions } = useTransactions(user);

  const now = new Date();
  const sameMonth = (d, monthsAgo) => {
    const dt = new Date(d);
    const target = new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1);
    return dt.getFullYear() === target.getFullYear() && dt.getMonth() === target.getMonth();
  };
  const earningsUnderReview = txData.earned.some(t => t.earningsState === "needs_review");
  const thisMonthEarned = hostEarnedTotal(txData.earned.filter(t => sameMonth(t.date, 0)));
  const allTimeEarned = hostEarnedTotal(txData.earned);
  const pendingAmount = txData.payouts.filter(p => p.status === "pending" || p.status === "in_transit").reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const avgRating = hostReviews.length ? (hostReviews.reduce((sum, review) => sum + review.rating, 0) / hostReviews.length).toFixed(1) : "—";
  const scrollToDashboardSection = sectionId => {
    if (sectionId === "host-dashboard-upcoming") {
      setBookingView("upcoming");
      setShowAllBookings(false);
    }
    document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="host-dashboard-v2" style={{ fontFamily: "'Poppins', sans-serif", background: C.warmWhite, minHeight: "calc(100vh - 88px)", overflow: "visible", display: "flex", flexDirection: "column" }}>

      {/* Welcome banner */}
      <div className="host-dashboard-hero" style={{ background: "linear-gradient(135deg, "+C.navy+", #33465A)", padding: "20px 24px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexShrink: 0 }}>
        <div>
          <div style={{ fontFamily: "'Poppins', sans-serif", color: C.white, fontSize: 20, fontWeight: 700 }}>Welcome back, {user?.name || "Host"} 👋</div>
          {user?.createdAt && Number.isFinite(Date.parse(user.createdAt)) && (
            <div style={{ color: "rgba(255,255,255,0.65)", fontSize: 12, marginTop: 3 }}>Host since {new Date(user.createdAt).toLocaleDateString("en-CA", { month: "long", year: "numeric", timeZone: "UTC" })}</div>
          )}
        </div>
        <button onClick={() => setTab?.("List Your Driveway")} className="host-dashboard-add-button" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 42, background: C.amber, color: C.navy, border: "none", borderRadius: 12, padding: "9px 16px", fontSize: 12, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}>+ Add listing</button>
      </div>

      {/* Content-sized responsive grid: overview first, details second. */}
      <div className="host-dashboard-main" style={{ width: "100%", maxWidth: 1240, margin: "0 auto", display: "grid", gridTemplateColumns: "minmax(0, 1.2fr) minmax(300px, 0.8fr)", gridTemplateRows: "auto auto auto", alignItems: "start", gap: 14, padding: 18, overflow: "visible", boxSizing: "border-box" }}>

      {hostLoading && <p role="status" style={{ gridColumn: "1 / -1", color: C.muted, margin: 0 }}>Loading your dashboard…</p>}
      {hostError && <div role="alert" style={{ gridColumn: "1 / -1", color: C.red }}>{hostError} <button type="button" onClick={() => setDashboardReload(value => value + 1)}>Try again</button></div>}

        {/* Stats row — spans full width */}
        <div className="host-dashboard-stat-grid" style={{ gridColumn: "1 / -1", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 12 }}>
          {[
            { label: earningsUnderReview ? "Known earnings this month" : "Earned this month", value: txLoading ? "…" : txError ? "Unavailable" : money(thisMonthEarned), icon: "💰", target: "host-dashboard-earnings" },
            { label: "Upcoming bookings", value: hostLoading ? "…" : hostError ? "Unavailable" : String(upcomingBookings.length), icon: "📅", target: "host-dashboard-upcoming" },
            { label: "Active listings", value: hostLoading ? "…" : hostError ? "Unavailable" : String(myListings.filter(l => l.active).length), icon: "🏠", target: "host-dashboard-listings" },
            { label: "Average rating", value: hostLoading ? "…" : hostError ? "Unavailable" : avgRating === "—" ? "—" : "★ "+avgRating, icon: "⭐", target: "host-dashboard-reviews" },
          ].map(s => (
            <button type="button" key={s.label} className="host-dashboard-stat" onClick={() => scrollToDashboardSection(s.target)} aria-label={`${s.label}: ${s.value}. Jump to section.`} style={{ background: C.white, border: "1px solid "+C.concrete, borderRadius: 14, padding: "14px 15px", display: "flex", alignItems: "center", gap: 11, minHeight: 88, fontFamily: "inherit", textAlign: "left", cursor: "pointer" }}>
              <div className="host-dashboard-stat-icon" style={{ width: 38, height: 38, borderRadius: 10, background: C.amberLight, display: "grid", placeItems: "center", fontSize: 18, flexShrink: 0 }}>{s.icon}</div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: 18, color: C.navy, whiteSpace: "nowrap" }}>{s.value}</div>
                <div style={{ fontSize: 10, color: C.muted, marginTop: 2 }}>{s.label}</div>
              </div>
            </button>
          ))}
        </div>

        {/* Current reservations and retained booking history */}
        <div id="host-dashboard-upcoming" className="host-dashboard-panel host-dashboard-upcoming" style={{ background: C.white, border: "1px solid "+C.concrete, borderRadius: 14, overflow: "visible", display: "flex", flexDirection: "column", scrollMarginTop: 112 }}>
          <div className="host-dashboard-panel-heading" style={{ minHeight: 50, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10, padding: "12px 15px", borderBottom: "2px solid "+C.amber }}>
            <div style={{ fontWeight: 700, fontSize: 14, color: C.navy }}>{bookingView === "history" ? "📅 Booking history" : "📅 Upcoming bookings"}</div>
            <button type="button" disabled={hostLoading} onClick={() => setDashboardReload(value => value + 1)} style={{ minHeight: 44, border: "none", background: "none", color: C.navy, fontSize: 10, fontWeight: 700, cursor: hostLoading ? "default" : "pointer" }}>Refresh bookings</button>
          </div>
          <div role="group" aria-label="Booking view" style={{ display: "flex", flexWrap: "wrap", gap: 8, padding: "10px 15px" }}>
            {[{ id: "upcoming", label: "Upcoming" }, { id: "history", label: "Booking history" }].map(view => (
              <button type="button" key={view.id} aria-pressed={bookingView === view.id} onClick={() => { setBookingView(view.id); setShowAllBookings(false); }} style={{ minHeight: 44, border: "1px solid " + C.concrete, borderRadius: 9, background: bookingView === view.id ? C.navy : C.white, color: bookingView === view.id ? C.white : C.navy, padding: "8px 12px", fontFamily: "inherit", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>{view.label}</button>
            ))}
          </div>
          {bookingView === "history" && <p style={{ fontSize: 11, color: C.muted, padding: "0 15px", margin: "0 0 10px" }}>Recent completed and cancelled bookings.{setTab && <> <button type="button" onClick={() => setTab("Transactions")} style={{ minHeight: 44, border: "none", background: "none", padding: 0, color: C.navy, fontFamily: "inherit", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>View charges and refunds in Transactions →</button></>}</p>}
          {!hostLoading && !hostError && visibleBookings.length > 3 && (
              <button type="button" onClick={() => setShowAllBookings(v => !v)} style={{ minHeight: 44, border: "none", background: "none", color: C.navy, padding: "4px 15px", fontSize: 10, fontWeight: 700, cursor: "pointer", alignSelf: "flex-end" }}>{showAllBookings ? "Show less" : `View all ${visibleBookings.length}`}</button>
            )}
          {cancelNotice && <div role="status" style={{ fontSize: 10, color: C.moss, padding: "9px 15px 0" }}>{cancelNotice}</div>}
          <div style={{ display: "flex", flexDirection: "column" }}>
            {!hostLoading && !hostError && visibleBookings.length === 0 && (
              <div style={{ fontSize: 11, color: C.muted, textAlign: "center", padding: "24px 15px" }}>{bookingView === "history" ? "No completed or cancelled bookings yet." : "No upcoming bookings."}</div>
            )}
            {!hostLoading && !hostError && visibleBookings.slice(0, showAllBookings ? visibleBookings.length : 3).map(b => (
              <div key={b.id} className="host-dashboard-booking-row" style={{ padding: "13px 15px", borderBottom: "1px solid "+C.concrete }}>
                <div className="host-dashboard-booking-heading">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 13, color: C.navy }}>{b.driver}</div>
                    <div style={{ fontSize: 10, color: C.muted, marginTop: 3 }}>{b.listing}</div>
                    <div style={{ fontSize: 10, color: C.muted, marginTop: 3 }}>Reservation #PK-{b.rawId}</div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 9, textAlign: "right", flexShrink: 0 }}>
                    <div>
                      <div style={{ display: "inline-flex", fontSize: 9, fontWeight: 700, padding: "3px 7px", borderRadius: 10, background: b.displayStatus === "Cancelled" ? C.redLight : C.mossLight, color: b.displayStatus === "Cancelled" ? C.red : C.moss }}>{b.displayStatus}</div>
                      <div style={{ fontWeight: 800, color: C.navy, fontSize: 13, marginTop: 4 }}><span style={{ display: "block", fontSize: 9, fontWeight: 400 }}>Driver booking total</span>{money(b.total)} CAD</div>
                      {b.refundReviewRequired && <p style={{ fontSize: 11, color: C.muted }}>Refund recorded or processing. <a href="/contact">Contact support</a> with cancellation or refund questions.</p>}
                    </div>
                    {b.canCancel && b.displayStatus === "Upcoming" && (
                      <div style={{ position: "relative" }}>
                        <button aria-label={`Actions for ${b.driver}'s booking`} aria-expanded={bookingActionId === b.id} onClick={() => setBookingActionId(id => id === b.id ? null : b.id)} className="host-dashboard-more-button">•••</button>
                        {bookingActionId === b.id && (
                          <div className="host-dashboard-action-menu">
                            <button onClick={() => { setBookingActionId(null); openCancellation(b); }}>Cancel booking</button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <div className="host-dashboard-booking-vehicle">
                  <BookingVehicleVisual vehicle={b.vehicle} />
                </div>
                {b.event && <EventDestinationSummary event={b.event} booking />}
                <BookingSchedule
                  date={b.date}
                  endDate={b.endDate}
                  startTime={b.startTime}
                  endTime={b.endTime}
                  timeZoneLabel={b.timeZoneLabel}
                  duration={b.duration}
                  bookingEnd={b.bookingEnd}
                  isActive={b.displayStatus === "Active"}
                  currentTime={currentTime}
                />
                <BookingPricingDetails pricing={b.pricingSummary} host />
                {b.bookingIsScheduled && <p style={{fontSize:12,color:C.navy,lineHeight:1.6}}>{scheduledCancellationText(b.cancellationPolicyVersion)}</p>}
                <BookingParkingDetails listing={b.listingDetails} spotLabel={b.spotLabel} vehicle={b.vehicle} />
              </div>
            ))}
          </div>
        </div>

        {/* My Listings */}
        <HostApplicationsView key={user.id} client={supabase} user={user} compact />
      <div id="host-dashboard-listings" className="host-dashboard-panel host-dashboard-listings" style={{ background: C.white, border: "1px solid "+C.concrete, borderRadius: 14, overflow: "visible", display: "flex", flexDirection: "column", scrollMarginTop: 112 }}>
          <div className="host-dashboard-panel-heading" style={{ minHeight: 50, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "12px 15px", borderBottom: "2px solid "+C.amber }}>
            <div style={{ fontWeight: 700, fontSize: 14, color: C.navy }}>🏠 Your listings</div>
            {myListings.length > 3 && (
              <button onClick={() => setShowAllListings(v => !v)} style={{ minHeight: 34, border: "none", background: "none", color: C.navy, padding: "4px 2px", fontSize: 10, fontWeight: 700, cursor: "pointer" }}>{showAllListings ? "Show less" : "Manage all"}</button>
            )}
          </div>
          {listingFeedback && <p className="host-dashboard-listing-feedback" role={listingFeedback.error ? "alert" : "status"} style={{padding: "0 15px", color: listingFeedback.error ? C.red : C.navy, fontSize: 13}}>{listingFeedback.message}</p>}
          <div style={{ display: "flex", flexDirection: "column" }}>
            {!hostLoading && !hostError && myListings.length === 0 && (
              <div style={{ fontSize: 11, color: C.muted, textAlign: "center", padding: "24px 15px" }}>No listings yet.</div>
            )}
            {myListings.slice(0, showAllListings ? myListings.length : 3).map(l => (
              <div key={l.id} className="host-dashboard-listing-row" style={{ display: "grid", gridTemplateColumns: "40px minmax(0, 1fr) auto auto", alignItems: "center", gap: 10, padding: "12px 15px", borderBottom: "1px solid "+C.concrete }}>
                <div style={{ width: 40, height: 40, borderRadius: 8, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><ListingThumb listing={l} fontSize={24} /></div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 12, color: C.navy, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{l.title}</div>
                  <div style={{ fontSize: 9, color: C.muted, marginTop: 3 }}>{money(displayListingRate(l).amount)}/{displayListingRate(l).suffix} · {l.bookings} bookings · {l.active ? "Active" : "Paused"}</div>
                </div>
                <span style={{ fontSize: 8, fontWeight: 700, padding: "3px 7px", borderRadius: 10, background: l.active ? C.mossLight : C.concrete, color: l.active ? C.moss : C.muted, flexShrink: 0 }}>{l.active ? "Active" : "Paused"}</span>
                {confirmDeleteId === l.id ? (
                  <ListingDeletionDialog title={l.title} busy={deletingId !== null} onConfirm={deleteListing} onClose={closeListingDeletion} />
                ) : (
                  <div style={{ position: "relative", flexShrink: 0 }}>
                    <button ref={node => { if (node) listingActionButtons.current.set(l.rawId, node); else listingActionButtons.current.delete(l.rawId); }} aria-label={`Actions for ${l.title}`} aria-expanded={listingActionId === l.id} onClick={() => setListingActionId(id => id === l.id ? null : l.id)} className="host-dashboard-more-button">•••</button>
                    {listingActionId === l.id && (
                      <div className="host-dashboard-action-menu">
                        <button onClick={() => { setListingActionId(null); openListingEdit(l); }}>Edit listing</button>
                        <button className="danger" onClick={() => { setListingActionId(null); openListingDeletion(l); }}>Delete listing</button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
            {myListings.length > 3 && !showAllListings && (
              <button onClick={() => setShowAllListings(true)} style={{ minHeight: 46, background: "none", border: "none", color: C.navy, fontSize: 10, fontWeight: 700, cursor: "pointer" }}>View all {myListings.length} listings →</button>
            )}
          </div>
        </div>

        {/* Earnings */}
        <div id="host-dashboard-earnings" className="host-dashboard-panel host-dashboard-earnings" style={{ background: C.white, border: "1px solid "+C.concrete, borderRadius: 14, overflow: "hidden", display: "flex", flexDirection: "column", scrollMarginTop: 112 }}>
          <div className="host-dashboard-panel-heading" style={{ minHeight: 50, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "12px 15px", borderBottom: "2px solid "+C.amber }}>
            <div style={{ fontWeight: 700, fontSize: 14, color: C.navy }}>💰 Earnings</div>
            {setTab && <button onClick={() => setTab("Transactions")} style={{ minHeight: 34, background: "none", border: "none", color: C.navy, fontWeight: 700, fontSize: 10, cursor: "pointer" }}>View all →</button>}
          </div>

          {/* Stripe Connect payout status — gates whether this host can actually get paid out */}
          <div style={{ padding: "13px 15px 0" }}>{!stripeStatus.loading && !stripeStatus.unavailable && (
            stripeStatus.payoutsEnabled ? (
              <div style={{ display: "flex", alignItems: "center", gap: 7, background: C.mossLight, border: "1px solid "+C.moss, borderRadius: 9, padding: "9px 11px", marginBottom: 10 }}>
                <span style={{ fontSize: 13 }}>✅</span>
                <span style={{ fontSize: 10, color: C.moss, fontWeight: 700 }}>Payouts active</span>
              </div>
            ) : (
              <div style={{ background: C.amberLight, border: "1px solid "+C.amber, borderRadius: 9, padding: "10px 11px", marginBottom: 10 }}>
                <div style={{ fontSize: 10, color: C.navy, fontWeight: 700, marginBottom: 7 }}>
                  {stripeStatus.accountId ? "⏳ Finish Stripe verification to get paid" : "⚠️ Set up payouts to get paid for bookings"}
                </div>
                <button onClick={connectStripe} disabled={connecting} style={{ minHeight: 36, background: C.amber, color: C.navy, border: "none", borderRadius: 8, padding: "6px 10px", fontSize: 10, fontWeight: 700, cursor: connecting ? "default" : "pointer", opacity: connecting ? 0.6 : 1 }}>
                  {connecting ? "Redirecting…" : stripeStatus.accountId ? "Finish setup →" : "Connect with Stripe →"}
                </button>
                {connectError && <div style={{ fontSize: 9, color: C.red, marginTop: 6 }}>{connectError}</div>}
              </div>
            )
          )}
            {stripeStatus.unavailable && <div role="alert" style={{ color: C.red, fontSize: 11, marginBottom: 10 }}>{connectError} <button type="button" onClick={() => setDashboardReload(value => value + 1)}>Try again</button></div>}
          </div>

          <div className="host-dashboard-earnings-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, padding: "0 15px 15px" }}>
            {[
              { label: earningsUnderReview ? "Known this month" : "This month", value: txLoading ? "…" : txError ? "Unavailable" : money(thisMonthEarned) },
              { label: "Pending payouts", value: txLoading ? "…" : txError || txData.payoutsUnavailable ? "Unavailable" : money(pendingAmount) },
              { label: earningsUnderReview ? "Known all time" : "All time", value: txLoading ? "…" : txError ? "Unavailable" : money(allTimeEarned) },
            ].map(s => (
              <div key={s.label} style={{ background: C.warmWhite, borderRadius: 9, padding: "10px 11px" }}>
                <div style={{ fontSize: 9, color: C.muted }}>{s.label}</div>
                <div style={{ fontWeight: 800, fontSize: 14, color: C.navy, marginTop: 3 }}>{s.value}</div>
              </div>
            ))}
          </div>
          <div role="status" style={{ fontSize: 10, color: C.muted, padding: "0 15px 12px" }}>
            {txError ? "Transaction history is temporarily unavailable." : earningsUnderReview ? "Some transactions need review. Totals include verified amounts only, before Stripe processing fees." : "Booking proceeds before Stripe processing fees. Payouts are shown separately."}
          </div>
        </div>

        {/* Recent Transactions */}
        <div className="host-dashboard-panel host-dashboard-transactions" style={{ background: C.white, border: "1px solid "+C.concrete, borderRadius: 14, overflow: "hidden", display: "flex", flexDirection: "column" }}>
          <div className="host-dashboard-panel-heading" style={{ minHeight: 50, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "12px 15px", borderBottom: "2px solid "+C.amber }}>
            <div style={{ fontWeight: 700, fontSize: 14, color: C.navy }}>🧾 Recent transactions</div>
            {setTab && <button onClick={() => setTab("Transactions")} style={{ minHeight: 34, background: "none", border: "none", color: C.navy, fontWeight: 700, fontSize: 10, cursor: "pointer" }}>View all →</button>}
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {txLoading && <div role="status" style={{ fontSize: 11, color: C.muted, padding: "16px 15px" }}>Loading…</div>}
            {!txLoading && txError && <div role="alert" style={{ fontSize: 11, color: C.red, padding: "16px 15px" }}>
              <p>We couldn't load your recent transactions.</p>
              <button type="button" onClick={retryTransactions} style={{ minHeight: 44, padding: "8px 12px", border: "1px solid " + C.navy, borderRadius: 8, background: C.white, color: C.navy, fontWeight: 600, cursor: "pointer" }}>Retry transactions</button>
            </div>}
            {!txLoading && !txError && txData.earned.length === 0 && <div style={{ fontSize: 11, color: C.muted, padding: "16px 15px" }}>No transactions yet.</div>}
            {!txLoading && !txError && txData.earned.slice(0, 3).map(t => {
              const presentation = hostTransactionPresentation(t);
              const amount = hostEarningsContribution(t);
              const showAmount = t.earningsState === "verified" || presentation.isIncome;
              return (
              <div key={t.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "12px 15px", borderBottom: "1px solid "+C.concrete }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: C.navy }}>{t.description}</div>
                  <div style={{ fontSize: 9, color: C.muted, marginTop: 3 }}>{new Date(t.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</div>
                </div>
                <div role="status" aria-label={`${presentation.label}${showAmount ? ` ${money(amount)}` : ""}`}
                  style={{ fontWeight: 700, fontSize: 12, color: amount > 0 ? C.moss : amount < 0 ? C.red : C.muted, whiteSpace: "nowrap", textAlign: "right" }}>
                  {showAmount ? `${amount > 0 ? "+" : ""}${money(amount)}` : presentation.label}
                  {showAmount && <div style={{ fontSize: 9, fontWeight: 400 }}>{presentation.label}</div>}
                </div>
              </div>
            );})}
          </div>
        </div>

        {/* Reviews received across all of this Host's listings */}
        <div id="host-dashboard-reviews" className="host-dashboard-panel host-dashboard-reviews" style={{ gridColumn: "1 / -1", background: C.white, border: "1px solid "+C.concrete, borderRadius: 14, overflow: "hidden", display: "flex", flexDirection: "column", scrollMarginTop: 112 }}>
          <div className="host-dashboard-panel-heading" style={{ minHeight: 50, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "12px 15px", borderBottom: "2px solid "+C.amber }}>
            <div style={{ fontWeight: 700, fontSize: 14, color: C.navy }}>⭐ Reviews</div>
            {hostReviews.length > 3 && (
              <button onClick={() => setShowAllReviews(value => !value)} style={{ minHeight: 34, background: "none", border: "none", color: C.navy, fontWeight: 700, fontSize: 10, cursor: "pointer" }}>{showAllReviews ? "Show less" : `View all ${hostReviews.length} →`}</button>
            )}
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {!hostLoading && !hostError && hostReviews.length === 0 && (
              <div style={{ fontSize: 11, color: C.muted, textAlign: "center", padding: "24px 15px" }}>No reviews yet. New Driver reviews will appear here.</div>
            )}
            {hostReviews.slice(0, showAllReviews ? hostReviews.length : 3).map(review => (
              <div key={review.id} className="host-dashboard-review-row" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: 12, padding: "13px 15px", borderBottom: "1px solid "+C.concrete }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 7, flexWrap: "wrap" }}>
                    <span style={{ fontWeight: 700, fontSize: 12, color: C.navy }}>{review.user}</span>
                    <span style={{ fontSize: 9, color: C.muted }}>{review.listing}</span>
                  </div>
                  {review.text && <p style={{ margin: "5px 0 0", fontSize: 10.5, lineHeight: 1.5, color: C.muted }}>{review.text}</p>}
                </div>
                <div style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                  <Stars rating={review.rating} size={11} />
                  <div style={{ fontSize: 9, color: C.muted, marginTop: 4 }}>{new Date(review.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>

      {editingListing && (
        <EditListingModal
          key={editingKey}
          listing={editingListing}
          onClose={closeListingEdit}
          onSave={saveListingEdit}
          isContextCurrent={isListingEditCurrent}
          returnFocus={() => listingActionButtons.current.get(editingListing.rawId)}
        />
      )}
      {cancelTarget && (
        <CancellationModal
          key={cancellationKey}
          title={`Cancel ${cancelTarget.driver}'s booking?`}
          actor="host"
          cancellationDeadline={cancelTarget.cancellationDeadline}
          busy={cancelBusy}
          error={cancelError}
          onClose={closeCancellation}
          onConfirm={cancelHostBooking}
        />
      )}
    </div>
  );
}
// ─── Messages Inbox ───────────────────────────────────────────────────────────
function FindParkingLink() {
  return <a className="ps-find-parking-link" href="/parking">Find parking</a>;
}

function MessagesView({ onOpenThread, user }) {
  const [dbConvos, setDbConvos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [inboxReload, setInboxReload] = useState(0);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    let active = true;
    setDbConvos([]); setError(""); setLoading(true);
    const load = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!active) return;
        if (!session?.access_token || session.user?.id !== user.id) throw new Error("Please sign in again to view messages.");
        const res = await fetch("/api/messages", { headers: { Authorization: `Bearer ${session.access_token}` }, cache: "no-store", signal: controller.signal });
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok) throw new Error(data.error || "We couldn't load your conversations right now.");
        if (!Array.isArray(data.conversations)) throw new Error("We couldn't load your conversations right now.");
        setLoading(false);
        setDbConvos((data.conversations || []).map(c => ({
          id: "db-" + c.listingId,
          bookingId: c.bookingId,
          participantId: c.participantId,
          title: c.title,
          host: c.otherParty,
          partyRole: c.partyRole,
          hostImg: "🧑",
          preview: c.preview,
        })));
      } catch (err) {
        if (!active) return;
        setLoading(false);
        setError(err.message || "We couldn't load your conversations right now.");
      }
    };
    load();
    return () => { active = false; controller.abort(); };
  }, [user?.id, inboxReload]);

  const conversations = dbConvos;

  return (
    <div style={{ padding: "24px 20px", fontFamily: "'Poppins', sans-serif", maxWidth: 560, margin: "0 auto" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 4 }}>
        <h2 style={{ fontFamily: "'Poppins', sans-serif", color: C.navy, fontSize: 22, margin: 0 }}>Messages</h2>
        <button type="button" disabled={loading || !user?.id} onClick={() => setInboxReload(value => value + 1)}
          style={{ minHeight: 44, padding: "8px 12px", border: "1px solid " + C.navy, borderRadius: 8, background: C.white, color: C.navy, fontWeight: 600, cursor: loading ? "default" : "pointer" }}>
          {loading ? "Loading inbox…" : error ? "Retry conversations" : "Refresh conversations"}
        </button>
      </div>
      <p style={{ color: C.muted, fontSize: 13, marginBottom: 20 }}>Your MyParkShare conversations.</p>
      {loading && <div role="status" style={{ color: C.muted, fontSize: 13 }}>Loading conversations…</div>}
      {error && <div role="alert" style={{ color: C.red, fontSize: 13 }}>{error}</div>}
      {!loading && !error && conversations.length === 0 && (
        <div style={{ textAlign: "center", color: C.muted, fontSize: 13, marginTop: 24 }}>
          <p>No conversations yet.</p>
          {user?.role === "driver" && <FindParkingLink />}
        </div>
      )}
      {conversations.map(l => (
        <button type="button" className="ps-conversation-row" key={messageConversationKey(user?.id, l)} onClick={() => onOpenThread(l)}
          style={{ width: "100%", textAlign: "left", font: "inherit", background: C.white, border: "1px solid "+C.concrete, borderRadius: 12, padding: "14px 16px", marginBottom: 10, cursor: "pointer", display: "flex", alignItems: "center", gap: 12, transition: "box-shadow 0.15s" }}
          onMouseEnter={e => e.currentTarget.style.boxShadow = "0 4px 14px rgba(27,42,59,0.08)"}
          onMouseLeave={e => e.currentTarget.style.boxShadow = "none"}>
          <span aria-hidden="true" style={{ width: 44, height: 44, borderRadius: "50%", background: C.navy, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, flexShrink: 0 }}>{l.hostImg}</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontWeight: 700, fontSize: 14, color: C.navy }}>{l.host}</span>
            <span style={{ display: "block", fontSize: 11, color: C.muted, marginBottom: 2 }}>{l.title}</span>
            <span style={{ display: "block", fontSize: 12, color: C.muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.preview}</span>
          </span>
          <span aria-hidden="true" style={{ fontSize: 16, color: C.muted, flexShrink: 0 }}>›</span>
        </button>
      ))}
    </div>
  );
}

// Shared driveway frame — renders the reference photo you supplied as the
// background (road, sidewalk, hedges, and garage baked into the image
// itself) and positions spot tiles precisely over the pavement region.
// Add the image file to your repo at: public/driveway-template.png
const DRIVEWAY_IMG = "/driveway-template.png";
const DRIVEWAY_ASPECT = 1065 / 1477; // matches the Garage-top template image's own width/height

// Pavement boundary, measured pixel-for-pixel from the template photo (as a % of
// the frame's total width/height). This is the ONLY place that needs updating if
// the template image is ever swapped — every driveway view in the app (host
// spot-marking, renter spot picker, booking summary) reads from here, so tiles
// stay correctly scaled and positioned on the pavement everywhere at once.
const DRIVEWAY_PAVEMENT = { top: "16%", left: "23%", right: "24%", bottom: "18%" };

function DrivewayFrame({ children }) {
  return (
    <div style={{
      position: "relative", width: "100%", maxWidth: "100%", aspectRatio: DRIVEWAY_ASPECT, boxSizing: "border-box",
      flexShrink: 0, flexGrow: 0, flexBasis: "auto", alignSelf: "stretch",
      borderRadius: 18, overflow: "hidden", border: "3px solid " + C.navy, boxShadow: "0 6px 18px rgba(28,43,57,0.18)",
      backgroundImage: `url(${DRIVEWAY_IMG})`, backgroundSize: "100% 100%", backgroundRepeat: "no-repeat", backgroundColor: "#EFEAE0",
    }}>
      {/* Pavement region — reads from DRIVEWAY_PAVEMENT above so it's consistent everywhere */}
      <div style={{ position: "absolute", ...DRIVEWAY_PAVEMENT, display: "flex", alignItems: "center", justifyContent: "center", padding: "3% 4%", boxSizing: "border-box", overflow: "hidden" }}>
        {children}
      </div>
    </div>
  );
}

// Renter-facing version: shows which spots are for rent, lets the driver pick theirs.
function SpotPicker({ availableCount, chosen, onChoose, spotStates, availableData = null, isRealListing = false, vehicle = null }) {
  const layout = getListingSpotLayout({
    spaces: availableCount,
    spots: Array.isArray(spotStates) ? spotStates.map(forRent => ({ forRent })) : [],
  });
  const labels = layout.map(spot => spot.label);
  const columns = labels.length === 1 ? 1 : 2;
  const rows = Math.max(1, Math.ceil(labels.length / columns));
  return (
    <>
    <DrivewayFrame>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`, gap: "3%", width: "86%", height: "90%", maxWidth: "86%", margin: "0 auto", boxSizing: "border-box", overflow: "hidden" }}>
        {labels.map((l, i) => {
          const hostEnabled = layout[i].forRent;
          // A real Spot A/B/C/D cannot be selected before this exact
          // booking window is verified by the availability API.
          const isAvailable = canChooseListingSpot({
            isRealListing, hostRentable: hostEnabled, availableData, label: l,
          });
          const isChosen = chosen === i && isAvailable;
          return (
            <button key={l} className={`ps-spot-picker-bay${isChosen ? " is-selected" : ""}`} disabled={!isAvailable} onClick={() => isAvailable && onChoose(i)} style={{
              borderRadius: 10, cursor: isAvailable ? "pointer" : "default", minWidth: 0, minHeight: 0, width: "100%", height: "100%", boxSizing: "border-box",
              border: isChosen ? "4px solid " + C.hazard : "3px solid " + (isAvailable ? C.moss : "#B0AA9C"),
              background: isChosen ? C.mossLight : isAvailable ? "#F7F3E7" : "#EAE6DA", opacity: isAvailable ? 1 : 0.8,
              // Selected spots use two dedicated rows: readable Spot label,
              // then the remaining bay entirely for the approved vehicle.
              // Unselected availability/unavailable spots keep their layout.
              display: isChosen ? "grid" : "flex",
              gridTemplateColumns: isChosen ? "minmax(0, 1fr)" : undefined,
              gridTemplateRows: isChosen ? "min-content minmax(0, 1fr)" : undefined,
              flexDirection: "column", alignItems: "center",
              justifyContent: isChosen ? "stretch" : "center",
              // Reserve breathing room above the selected label so the
              // 4px orange border can't clip "Spot A" or "Spot B".
              gap: isChosen ? 1 : rows > 2 ? 2 : 4, padding: isChosen ? "10px 5px 5px" : "3% 3%", overflow: "hidden",
              fontFamily: "'Poppins', sans-serif", color: C.navy, transition: "all 0.15s",
              boxShadow: isChosen ? "0 3px 10px rgba(226,87,28,0.35)" : "0 2px 6px rgba(0,0,0,0.12)",
            }}>
              <span className="ps-spot-picker-label" style={{
                fontWeight: 800, fontSize: isChosen ? 12 : 13, lineHeight: 1.25,
                textAlign: "center", width: "100%", boxSizing: "border-box",
                whiteSpace: "nowrap", flexShrink: 0,
                // Move the selected label 4px up to make room for a slightly
                // larger car. Keep its approved 1.5px horizontal centering and
                // compression, so the text clears the orange ring on mobile.
                paddingRight: isChosen ? 4 : 0,
                transform: isChosen ? "translate(-1.5px, -4px) scaleX(0.86)" : undefined,
              }}>Spot {l}</span>
              {isChosen && hasDrivewayVehicle(vehicle) ? (
                <DrivewayCarVisual vehicle={vehicle} />
              ) : isChosen ? (
                <span className="ps-spot-picker-no-vehicle">Select vehicle</span>
              ) : isAvailable ? (
                <img src="/car-icon.png" alt="" style={{ width: "44%", maxWidth: rows > 2 ? 32 : 54, flexShrink: 0, objectFit: "contain" }} />
              ) : (
                <span style={{ fontSize: rows > 2 ? 24 : 42, flexShrink: 0, lineHeight: 1 }}>🚫</span>
              )}
              {/* Selection is conveyed by the orange bay outline and vehicle.
                  No "Your spot" label stealing height from the car. */}
              {!isChosen && (
                <span style={{ fontSize: 9, fontWeight: 800, textAlign: "center", lineHeight: 1.15, flexShrink: 0, color: isAvailable ? C.moss : C.muted }}>{listingSpotStatusText({ isAvailable, hostEnabled, isRealListing, availableData, label: l })}</span>
              )}
            </button>
          );
        })}
      </div>
    </DrivewayFrame>
    {layout.length === 0 && <p role="status">No parking spots are configured for this listing.</p>}
    {Object.values(availableData?.spotState || {}).includes("held") && <p role="status" style={{ color: C.muted, fontSize: 12, lineHeight: 1.5 }}>
      Checkout in progress means a temporary hold, lasting up to 30 minutes from checkout start. It becomes a booking only after payment is confirmed.
    </p>}
    </>
  );
}

// Read-only booking view shared by Drivers and Hosts. It pairs the listing's
// property photo with the exact space saved on the booking so both people see
// the same arrival reference and parking assignment.
function BookedSpotDiagram({ listing, selectedIndex, selectedLabel, vehicle }) {
  const configuredSpots = Array.isArray(listing?.spots) ? listing.spots : [];
  const total = Math.min(8, Math.max(Number(listing?.spaces) || 1, configuredSpots.length, selectedIndex + 1));
  const labels = Array.from({ length: total }, (_, index) => String.fromCharCode(65 + index));
  const columns = total === 1 ? 1 : 2;
  const rows = Math.ceil(total / columns);

  return (
    <DrivewayFrame>
      <div className="ps-booked-spot-grid" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` }}>
        {labels.map((label, index) => {
          const isSelected = index === selectedIndex;
          const isRentable = configuredSpots.length ? configuredSpots[index]?.forRent !== false : index < (Number(listing?.spaces) || 1);
          return (
            <div key={label} className={`ps-booked-spot${isSelected ? " is-selected" : ""}${!isRentable ? " is-private" : ""}`}>
              <strong>Spot {label}</strong>
              {isSelected ? (
                hasDrivewayVehicle(vehicle)
                  ? <DrivewayCarVisual vehicle={vehicle} />
                  : <img className="ps-driveway-car-roof" src={premiumVehicleUrl({})} alt="Neutral car illustration; booked vehicle details unavailable" draggable={false} />
              ) : <span aria-hidden="true">{isRentable ? "" : "🚫"}</span>}
              <small>{isSelected ? "RESERVED" : isRentable ? "" : "NOT FOR RENT"}</small>
            </div>
          );
        })}
      </div>
      <span className="ps-booked-spot-screenreader">Reserved parking space: Spot {selectedLabel}</span>
    </DrivewayFrame>
  );
}

function BookingParkingDetails({ listing, spotLabel: bookedSpotLabel, compact = false, vehicle = null, children = null }) {
  const previewDialog = useRef(null);
  const previewTitleId = useId();
  const [previewOpen, setPreviewOpen] = useState(false);
  useEffect(() => {
    if (previewOpen && previewDialog.current && !previewDialog.current.open) {
      previewDialog.current.showModal();
    }
  }, [previewOpen]);

  if (!listing) return null;
  const photos = Array.isArray(listing.photos) ? listing.photos : [];
  const propertyPhoto = [listing.img, ...photos].find(photo => typeof photo === "string" && /^(data:image\/|https?:\/\/|\/)/i.test(photo));
  const selectedLabel = String(bookedSpotLabel || "").trim().toUpperCase();
  const selectedIndex = /^[A-Z]$/.test(selectedLabel) ? selectedLabel.charCodeAt(0) - 65 : -1;
  const configuredSpots = Array.isArray(listing.spots) ? listing.spots : [];
  const selectedSpot = selectedIndex >= 0 ? configuredSpots[selectedIndex] : null;
  const hasSatelliteSpot = Boolean(
    import.meta.env.VITE_GOOGLE_MAPS_API_KEY
    && Number.isFinite(Number(listing.lat))
    && Number.isFinite(Number(listing.lng))
    && selectedSpot?.bounds
    && ["north", "south", "east", "west"].every(key => Number.isFinite(Number(selectedSpot.bounds[key]))),
  );

  return (
    <>
    <section className={`ps-booking-parking-details${compact ? " is-compact" : ""}${children ? " has-controls" : ""}`} aria-label="Property and reserved parking space">
      <div className="ps-booking-parking-panel ps-booking-property-panel">
        <div className="ps-booking-parking-heading">
          <span>Property photo</span>
          <small>Match this property when you arrive</small>
        </div>
        {propertyPhoto ? (
          <img className="ps-booking-property-photo" src={propertyPhoto} alt={`Property at ${listing.address || listing.title || "your parking reservation"}`} loading="lazy" decoding="async" />
        ) : (
          <div className="ps-booking-property-placeholder" role="img" aria-label="Property photo unavailable">🏠<span>Property photo unavailable</span></div>
        )}
        {children}
      </div>
      <div className="ps-booking-parking-panel">
        <div className="ps-booking-parking-heading">
          <span>Reserved parking space</span>
          <strong>{selectedIndex >= 0 ? `Spot ${selectedLabel}` : "See arrival instructions"}</strong>
        </div>
        <div className="ps-booking-space-preview">
        {selectedIndex >= 0 ? (
          hasSatelliteSpot ? (
            <ListingSatelliteView
              lat={Number(listing.lat)}
              lng={Number(listing.lng)}
              spots={configuredSpots}
              chosen={selectedIndex}
              chosenColor={C.amber}
              height={compact ? 128 : 260}
              vehicle={vehicle}
            />
          ) : (
            <BookedSpotDiagram listing={listing} selectedIndex={selectedIndex} selectedLabel={selectedLabel} vehicle={vehicle} />
          )
        ) : (
          <div className="ps-booking-property-placeholder"><span>No parking-space label is saved for this booking.</span></div>
        )}
        </div>
      </div>
      {compact && (
        <button type="button" className="ps-booking-preview-button" onClick={() => setPreviewOpen(true)}
          aria-label={`View larger property and parking-space previews for ${listing.title || "this booking"}`}>
          View larger previews <span aria-hidden="true">↗</span>
        </button>
      )}
    </section>
    {compact && createPortal(
      <dialog ref={previewDialog} className="ps-booking-preview-dialog" aria-labelledby={previewTitleId}
        onClose={() => setPreviewOpen(false)}
        onClick={event => { if (event.target === event.currentTarget) previewDialog.current.close(); }}>
        <header>
          <h3 id={previewTitleId}>Property &amp; parking space</h3>
          <button type="button" aria-label="Close parking previews" onClick={() => previewDialog.current.close()}>×</button>
        </header>
        {previewOpen && (
          <>
            <p>{listing.address || listing.title}</p>
            <BookingParkingDetails listing={listing} spotLabel={bookedSpotLabel} vehicle={vehicle} />
          </>
        )}
      </dialog>,
      document.body,
    )}
    </>
  );
}

// ─── Driveway spot template ────────────────────────────────────────────────────
function DrivewaySpotMap({ total, selected, onToggle }) {
  const labels = Array.from({ length: total }, (_, i) => String.fromCharCode(65 + i));
  const cols = total <= 1 ? 1 : 2;
  const rows = Math.ceil(total / cols);
  return (
    <DrivewayFrame>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)`, gap: "3%", width: "86%", height: "90%", maxWidth: "86%", margin: "0 auto", boxSizing: "border-box", overflow: "hidden" }}>
        {labels.map((l, i) => {
          const on = !!selected[i];
          return (
            <button key={l} onClick={() => onToggle(i)} style={{
              position: "relative", borderRadius: 10, cursor: "pointer", minWidth: 0, minHeight: 0, width: "100%", height: "100%", boxSizing: "border-box",
              background: on ? "#F7F3E7" : "#EAE6DA", border: "3px solid " + (on ? C.moss : "#B0AA9C"),
              display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, padding: "3% 3%", overflow: "hidden",
              fontFamily: "'Poppins', sans-serif", transition: "all 0.15s", boxShadow: "0 2px 6px rgba(0,0,0,0.12)",
            }}>
              <span style={{ fontWeight: 800, fontSize: 13, color: C.navy, whiteSpace: "nowrap", flexShrink: 0 }}>Spot {l}</span>
              {on ? (
                <img src="/car-icon.png" alt="" style={{ width: "44%", maxWidth: 54, flexShrink: 0, objectFit: "contain" }} />
              ) : (
                <span style={{ fontSize: 42, flexShrink: 0, lineHeight: 1 }}>🔒</span>
              )}
              <span style={{ fontSize: 9, fontWeight: 800, color: on ? C.moss : C.muted, letterSpacing: "0.02em", textAlign: "center", lineHeight: 1.15, flexShrink: 0 }}>{on ? "FOR RENT" : "PRIVATE"}</span>
            </button>
          );
        })}
      </div>
    </DrivewayFrame>
  );
}

// Read-only version used on the final Host Preview step. It deliberately uses
// the same driveway artwork and spot language Drivers see, without letting the
// Host accidentally change the configuration while reviewing it.
function DrivewaySpotPreview({ total, selected }) {
  const safeTotal = Math.max(1, Math.min(8, Number(total) || 1));
  const labels = Array.from({ length: safeTotal }, (_, i) => String.fromCharCode(65 + i));
  const cols = safeTotal <= 1 ? 1 : 2;
  const rows = Math.ceil(safeTotal / cols);
  return (
    <DrivewayFrame>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)`, gap: "3%", width: "86%", height: "90%", maxWidth: "86%", margin: "0 auto", boxSizing: "border-box", overflow: "hidden" }}>
        {labels.map((label, i) => {
          const available = !!selected[i];
          return (
            <div key={label} style={{
              position: "relative", borderRadius: 10, minWidth: 0, minHeight: 0, width: "100%", height: "100%", boxSizing: "border-box",
              background: available ? "#F7F3E7" : "#EAE6DA", border: "3px solid " + (available ? C.moss : "#B0AA9C"),
              display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, padding: "3% 3%", overflow: "hidden",
              fontFamily: "'Poppins', sans-serif", boxShadow: "0 2px 6px rgba(0,0,0,0.12)",
            }}>
              <span style={{ fontWeight: 800, fontSize: 13, color: C.navy, whiteSpace: "nowrap", flexShrink: 0 }}>Spot {label}</span>
              {available ? (
                <img src="/car-icon.png" alt="" aria-hidden="true" style={{ width: "44%", maxWidth: 54, flexShrink: 0, objectFit: "contain" }} />
              ) : (
                <span aria-hidden="true" style={{ fontSize: 42, flexShrink: 0, lineHeight: 1 }}>🚫</span>
              )}
              <span style={{ fontSize: 9, fontWeight: 800, color: available ? C.moss : C.muted, textAlign: "center", lineHeight: 1.15, flexShrink: 0 }}>{available ? "Available" : "Not for rent"}</span>
            </div>
          );
        })}
      </div>
    </DrivewayFrame>
  );
}



// ─── Driveway spot template — satellite view ───────────────────────────────────
// Lets a host draw a box over their actual driveway (aerial imagery) for each
// parking spot they're offering, instead of guessing at an abstract grid.
const SPOT_FILL_RENT = "rgba(63,122,94,0.35)";   // moss green — for rent
const SPOT_FILL_PRIVATE = "rgba(28,43,57,0.35)"; // navy — private / not for rent
const SPOT_STROKE_RENT = "#3F7A5E";
const SPOT_STROKE_PRIVATE = "#0E1B2E";

function DrivewaySpotSatelliteMap({ center, spots, onAddSpot, onToggleSpot, onRemoveSpot, onUnavailable, maxSpots = 8 }) {
  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY,
    libraries: GOOGLE_MAPS_LIBRARIES,
  });
  const [draft, setDraft] = useState(null);
  const [drawError, setDrawError] = useState("");
  const mapRef = useRef(null);
  const drawingRef = useRef(null);
  const previewRef = useRef(null);
  const drawToggle = useRef(null);
  const instructionsId = useId();
  const locationKey = `${center.lat}:${center.lng}`;
  const latest = useRef(null);
  latest.current = {locationKey, center, spots, maxSpots, onAddSpot};
  // Keep the camera stable while the draft preview changes or spots are added.
  const mapCenter = useMemo(() => ({lat: center.lat, lng: center.lng}), [center.lat, center.lng]);
  if (drawingRef.current && (drawingRef.current.locationKey !== locationKey || spots.length >= maxSpots)) drawingRef.current = null;
  const drawing = Boolean(draft && drawingRef.current === draft);
  const firstCorner = drawing ? draft.first : null;
  const preview = firstCorner ? {north: firstCorner.lat, south: firstCorner.lat, east: firstCorner.lng, west: firstCorner.lng} : null;
  const changeDraft = next => { drawingRef.current = next; setDraft(next); setDrawError(""); };
  useEffect(() => { changeDraft(null); }, [locationKey, maxSpots]);
  useEffect(() => () => { drawingRef.current = null; mapRef.current = null; }, []);
  useEffect(() => { if (loadError) onUnavailable?.(); }, [loadError, onUnavailable]);

  const chooseCorner = latLng => {
    const current = drawingRef.current, context = latest.current;
    if (!current || current.locationKey !== locationKey || current.locationKey !== context.locationKey) return;
    if (context.spots.length >= context.maxSpots) { changeDraft(null); return; }
    const point = satelliteSpotPoint(latLng, context.center);
    if (!point) { setDrawError("Choose a corner close to your confirmed driveway pin."); return; }
    if (!current.first) { changeDraft({...current, first: point, second: null}); return; }
    const bounds = satelliteSpotBounds(current.first, point);
    if (!bounds) { setDrawError("Choose a different opposite corner so the spot has both width and height."); return; }
    // Invalidate synchronously: repeated/stale map clicks cannot save twice.
    changeDraft(null);
    context.onAddSpot(bounds);
    drawToggle.current?.focus();
  };
  const previewCorner = event => {
    const current = drawingRef.current;
    if (!current?.first || current.locationKey !== locationKey || latest.current.locationKey !== locationKey) return;
    const point = satelliteSpotPoint(event.latLng, latest.current.center);
    const bounds = point && satelliteSpotBounds(current.first, point);
    // Keep hover out of React updates that replace the map's event listeners
    // between mouse-down and mouse-up and can lose the finishing click.
    if (bounds) previewRef.current?.setBounds(bounds);
  };

  const boxStyle = { width: "100%", height: 320, borderRadius: 14, background: "#F4F1E8", display: "flex", alignItems: "center", justifyContent: "center", color: C.muted, fontSize: 13, textAlign: "center", padding: 16 };
  if (!import.meta.env.VITE_GOOGLE_MAPS_API_KEY) return <div style={boxStyle}>Satellite view unavailable — missing Google Maps API key</div>;
  if (loadError) return <div style={boxStyle}>Couldn't load satellite imagery</div>;
  if (!isLoaded) return <div style={boxStyle}>Loading satellite imagery…</div>;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }} onKeyDown={event => {
      if (event.key === "Escape" && drawingRef.current) { event.preventDefault(); changeDraft(null); drawToggle.current?.focus(); }
    }}>
      <div style={{ borderRadius: 14, overflow: "hidden", border: "3px solid " + C.navy, boxShadow: "0 6px 18px rgba(28,43,57,0.18)" }}>
        <GoogleMap
          mapContainerStyle={{ width: "100%", height: 320 }}
          center={mapCenter}
          zoom={19}
          mapTypeId="satellite"
          onLoad={map => { mapRef.current = map; }}
          onUnmount={() => { drawingRef.current = null; mapRef.current = null; }}
          onClick={event => chooseCorner(event.latLng)}
          onMouseMove={previewCorner}
          options={{ mapTypeId: "satellite", disableDefaultUI: true, zoomControl: true, tilt: 0, clickableIcons: false, keyboardShortcuts: true, disableDoubleClickZoom: drawing, draggableCursor: drawing ? "crosshair" : undefined }}
        >
          {firstCorner && <Marker position={firstCorner} label="1" options={{clickable: false}} />}
          {preview && <Rectangle bounds={preview} onLoad={rectangle => { previewRef.current = rectangle; }} onUnmount={() => { previewRef.current = null; }} options={{fillColor: SPOT_STROKE_RENT, fillOpacity: 0.2, strokeColor: SPOT_STROKE_RENT, strokeWeight: 2, clickable: false}} />}
          {spots.map((s) => (
            <Rectangle
              key={s.id}
              bounds={s.bounds}
              options={{
                fillColor: s.forRent ? SPOT_STROKE_RENT : SPOT_STROKE_PRIVATE,
                fillOpacity: 0.35,
                strokeColor: s.forRent ? SPOT_STROKE_RENT : SPOT_STROKE_PRIVATE,
                strokeWeight: 2,
                clickable: !drawing,
              }}
              onClick={() => { if (!drawingRef.current) onToggleSpot(s.id); }}
            />
          ))}
          {spots.map((s, i) => {
            const cLat = (s.bounds.north + s.bounds.south) / 2, cLng = (s.bounds.east + s.bounds.west) / 2;
            return (
              <OverlayView key={"lbl-" + s.id} position={{ lat: cLat, lng: cLng }} mapPaneName={OverlayView.OVERLAY_MOUSE_TARGET}>
                <div style={{ transform: "translate(-50%,-50%)", display: "flex", flexDirection: "column", alignItems: "center", gap: 2, pointerEvents: "none" }}>
                  <span style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 800, fontSize: 11, whiteSpace: "nowrap", color: "#fff", textShadow: "0 1px 3px rgba(0,0,0,0.7)" }}>
                    Spot {String.fromCharCode(65 + i)} {s.forRent ? "· FOR RENT" : "· PRIVATE"}
                  </span>
                  <button type="button" aria-label={`Remove spot ${String.fromCharCode(65 + i)}`} disabled={drawing} onClick={() => { if (!drawingRef.current) onRemoveSpot(s.id); }} style={{ pointerEvents: drawing ? "none" : "auto", width: 44, height: 44, borderRadius: "50%", background: "rgba(28,43,57,0.85)", color: "#fff", border: "none", fontSize: 11, cursor: "pointer", lineHeight: "18px" }}>×</button>
                </div>
              </OverlayView>
            );
          })}
        </GoogleMap>
      </div>
      <p id={instructionsId} role="status" style={{ fontSize: 12, color: C.navy, margin: 0 }}>
        {drawing
          ? firstCorner ? "Choose the opposite corner to finish this spot. You can tap the photo, or move the map with its arrow keys and use the map-centre button."
            : "Choose the first corner of this spot. You can tap the photo, or move the map with its arrow keys and use the map-centre button."
          : "Start drawing, then tap two opposite corners of each parking space. Tap a saved spot to switch it between for-rent and private."}
      </p>
      {drawError && <p role="alert" style={{fontSize: 12, color: C.red, margin: 0}}>{drawError}</p>}
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", gap: 10 }}>
        {drawing && <button type="button" aria-describedby={instructionsId} onClick={() => chooseCorner(mapRef.current?.getCenter())}
          style={{minHeight: 44, background: C.white, color: C.navy, border: "1px solid " + C.navy, borderRadius: 8, padding: "8px 14px", fontWeight: 700, cursor: "pointer"}}>
          {firstCorner ? "Set opposite corner at map centre" : "Set first corner at map centre"}
        </button>}
        <button ref={drawToggle} type="button" aria-pressed={drawing} aria-describedby={instructionsId}
          onClick={() => {
            if (drawingRef.current) changeDraft(null);
            else if (latest.current.locationKey === locationKey && latest.current.spots.length < latest.current.maxSpots) changeDraft({locationKey, first: null, second: null});
          }}
          disabled={!drawing && spots.length >= maxSpots}
          style={{ minHeight: 44, background: drawing ? C.navy : C.amber, color: drawing ? "#fff" : C.navy, border: "none", borderRadius: 8, padding: "8px 14px", fontWeight: 700, fontSize: 12, cursor: !drawing && spots.length >= maxSpots ? "not-allowed" : "pointer", fontFamily: "'Poppins', sans-serif" }}>
          {drawing ? "Cancel drawing" : spots.length === 0 ? "✏️ Draw your first spot" : "+ Draw another spot"}
        </button>
      </div>
    </div>
  );
}

// ─── List Driveway ────────────────────────────────────────────────────────────
function PinAdjustMap({ lat, lng, onChange }) {
  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY,
    libraries: GOOGLE_MAPS_LIBRARIES,
  });
  if (!import.meta.env.VITE_GOOGLE_MAPS_API_KEY || typeof lat !== "number" || typeof lng !== "number" || loadError) return null;
  if (!isLoaded) {
    return <div style={{ width: "100%", height: 200, borderRadius: 12, background: "#F4F1E8", display: "flex", alignItems: "center", justifyContent: "center", color: C.muted, fontSize: 13 }}>Loading map…</div>;
  }
  return (
    <div style={{ borderRadius: 12, overflow: "hidden", border: "2px solid " + C.navy }}>
      <GoogleMap
        mapContainerStyle={{ width: "100%", height: 200 }}
        center={{ lat, lng }}
        zoom={19}
        mapTypeId="satellite"
        options={{ disableDefaultUI: true, zoomControl: true, tilt: 0, clickableIcons: false }}
      >
        <Marker
          position={{ lat, lng }}
          draggable
          onDragEnd={(e) => onChange({ lat: e.latLng.lat(), lng: e.latLng.lng() })}
        />
      </GoogleMap>
    </div>
  );
}
function ListDrivewayView({ user }) {
  const [step, setStep] = useState(1);
  const [publishError, setPublishError] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [uploadProgress, setUploadProgress] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [hostLegalAccepted,setHostLegalAccepted] = useState(false);
  const hostLegalAcceptedRef = useRef(hostLegalAccepted);
  hostLegalAcceptedRef.current = hostLegalAccepted;
  const publication = useMemo(() => createListingPublication({client: supabase, hostId: user?.id,
    submit: (client, payload, fetcher, hostId) => {
      const acceptance=legalAcceptancePayload(hostLegalAcceptedRef.current);
      // A pending receipt keeps its original request, photos and price. Only
      // the outgoing copy can gain freshly acknowledged QA policies when a
      // legacy draft needs them; an already-submitted replay needs no consent.
      return submitHostApplication(client,acceptance?.acceptTerms ? {...payload,legalAcceptance:acceptance} : payload,fetcher,hostId);
    }, receiptPrefix: "parkshare:host-application"}), [user?.id]);
  const publicationRef = useRef(publication);
  publicationRef.current = publication;
  const [publicationPending, setPublicationPending] = useState(() => publication.pending);
  const [publishedDetails, setPublishedDetails] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  useEffect(() => { setPublicationPending(publication.pending); setPublishedDetails(null); setSubmitted(false); setPublishing(false); setPublishError(""); setHostLegalAccepted(false); }, [publication]);
  const photoPreviewUrls = useRef(new Set());
  useEffect(() => () => {
    for (const url of photoPreviewUrls.current) URL.revokeObjectURL(url);
    photoPreviewUrls.current.clear();
  }, []);
  const [form, setForm] = useState({
    street: "", city: "", region: "", postal: "", ownershipApplicationId: null,
    photos: [], totalSpots: 3, selectedSpots: [true, true, false], spots: [],
    price: "", pricing:listingRateOptions(), covered: false, cctv: false, lighting: false, snowRemoval: false, evCharging: false, gated: false, description: "",
    availability: createAvailabilityPreset("anytime"),
  });
  useEffect(() => { if (LEGAL_ACCEPTANCE_QA) setHostLegalAccepted(false); }, [form]);
  const [spotMapUnavailable, setSpotMapUnavailable] = useState(false);
  const handleSpotMapUnavailable = useCallback(() => { setSpotMapUnavailable(true); setForm(current => ({...current, spots: []})); }, []);
  const [zoneResult, setZoneResult] = useState(null);
  const [zoneRetry, setZoneRetry] = useState(0);
  const locationKey = hasListingCoordinates(form) ? `${form.lat}:${form.lng}` : "";
  const propertyTimeZone = zoneResult?.key === locationKey ? zoneResult.timeZone : null;
  useEffect(() => { setSpotMapUnavailable(false); }, [locationKey]);
  useEffect(() => {
    if (!locationKey) return;
    const controller = new AbortController();
    setZoneResult(null);
    requestPropertyTimeZone(supabase, {lat: form.lat, lng: form.lng}, controller.signal)
      .then(timeZone => {
        if (controller.signal.aborted) return;
        setZoneResult({key: locationKey, timeZone});
        setForm(current => ({...current, availability: {...normalizeAvailability(current.availability), timezone: timeZone}}));
      }).catch(error => { if (!controller.signal.aborted) setZoneResult({key: locationKey, error: error.message}); });
    return () => controller.abort();
  }, [locationKey, user?.id, zoneRetry]);
  const [suggestions, setSuggestions] = useState([]);
  const [loadingSug, setLoadingSug] = useState(false);
  const debounceRef = useRef(null);
  const addressRequest = useRef(0);
  const addressAbort = useRef(null);
  useEffect(() => () => { clearTimeout(debounceRef.current); addressRequest.current++; addressAbort.current?.abort(); }, []);
  const update = (k, v) => {
    if (["street", "city", "region", "postal"].includes(k)) {
      addressRequest.current++; addressAbort.current?.abort(); clearTimeout(debounceRef.current); setSuggestions([]); setLoadingSug(false);
      setForm(f => changeListingAddress(f, k, v));
    } else setForm(f => ({ ...f, [k]: v }));
  };
  const inputStyle = { width: "100%", border: "1px solid "+C.concrete, borderRadius: 8, padding: "10px 14px", fontSize: 14, color: C.navy, fontFamily: "'Poppins', sans-serif", boxSizing: "border-box", outline: "none" };
  const labelStyle = { fontSize: 12, color: C.muted, display: "block", marginBottom: 6, fontWeight: 600 };
  const postalCheck = validateCanadianPostalCode(form.postal);
  const fullAddress = [form.street, form.city, [form.region, postalCheck.normalized || form.postal.trim()].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  useEffect(() => { setForm(current => ({...current,ownershipApplicationId:null})); }, [fullAddress, locationKey]);

  const searchAddress = (val) => {
    update("street", val);
    setSuggestions([]);
    clearTimeout(debounceRef.current);
    if (val.length < 3) { setLoadingSug(false); return; }
    setLoadingSug(true);
    const requestId = addressRequest.current;
    debounceRef.current = setTimeout(async () => {
      const controller = new AbortController(); addressAbort.current = controller;
      try {
        const res = await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=5&addressdetails=1&q=" + encodeURIComponent(val), { headers: { "Accept-Language": "en" }, signal: controller.signal });
        if (!res.ok) throw new Error("Address search unavailable");
        const data = await res.json();
        if (requestId !== addressRequest.current || controller.signal.aborted) return;
        const seenAddresses = new Set();
        setSuggestions(data.filter(d => Number.isFinite(Number(d.lat)) && Number.isFinite(Number(d.lon))).map(d => ({
          label: [d.address.house_number, d.address.road, d.address.city || d.address.town || d.address.suburb || d.address.village, d.address.state || d.address.state_district].filter(Boolean).join(", "),
          street: [d.address.house_number, d.address.road].filter(Boolean).join(" "),
          city: d.address.city || d.address.town || d.address.suburb || d.address.village || "",
          region: d.address.state || d.address.state_district || "",
          postal: d.address.postcode || "",
          lat: parseFloat(d.lat),
          lng: parseFloat(d.lon),
        })).filter(suggestion => {
          const address = suggestion.label.normalize("NFKC").trim().replace(/\s+/g, " ").replace(/\s*,\s*/g, ",").toLowerCase();
          if (!address || seenAddresses.has(address)) return false;
          seenAddresses.add(address);
          return true;
        }));
      } catch { if (requestId === addressRequest.current) setSuggestions([]); }
      if (requestId === addressRequest.current) setLoadingSug(false);
    }, 350);
  };
  const chooseSuggestion = (s) => { setZoneRetry(n => n + 1); addressRequest.current++; addressAbort.current?.abort(); clearTimeout(debounceRef.current); setLoadingSug(false); const code = validateCanadianPostalCode(s.postal); setForm(f => ({ ...f, street: s.street, city: s.city, region: s.region, postal: code.normalized || String(s.postal || ""), lat: s.lat, lng: s.lng, spots: [] })); setSuggestions([]); };

  const addPhotos = (files) => {
    setPhotoError("");
    const selected = Array.from(files || []);
    const remaining = Math.max(0, MAX_LISTING_PHOTOS - form.photos.length);
    if (selected.length > remaining) {
      setPhotoError(`You can upload up to ${MAX_LISTING_PHOTOS} photos per listing.`);
      return;
    }
    for (const file of selected) {
      const message = validateListingPhoto(file);
      if (message) { setPhotoError(message); return; }
    }
    // Browser object URLs show immediate previews without retaining multi-MB
    // Base64 strings in React state. The actual File is uploaded on Publish.
    const drafts = selected.map(file => {
      const url = URL.createObjectURL(file);
      photoPreviewUrls.current.add(url);
      return { name: file.name, url, file };
    });
    setForm(current => ({ ...current, photos: [...current.photos, ...drafts] }));
  };
  const removePhoto = (i) => {
    const photo = form.photos[i];
    if (photo?.url) {
      URL.revokeObjectURL(photo.url);
      photoPreviewUrls.current.delete(photo.url);
    }
    setPhotoError("");
    setForm(current => ({ ...current, photos: current.photos.filter((_, idx) => idx !== i) }));
  };

  const toggleSpot = (i) => setForm(f => { const s = [...f.selectedSpots]; s[i] = !s[i]; return { ...f, selectedSpots: s }; });
  const setTotalSpots = (n) => setForm(f => {
    const totalSpots = Math.max(1, Math.min(8, n));
    const selectedSpots = Array.from({ length: totalSpots }, (_, i) => f.selectedSpots[i] ?? true);
    return { ...f, totalSpots, selectedSpots };
  });

  // Satellite-drawn spots keep totalSpots/selectedSpots in sync so pricing (step 7)
  // and publish() — which only look at those two fields — work unchanged.
  const syncSpots = (f, spots) => ({ ...f, spots, totalSpots: Math.max(spots.length, 1), selectedSpots: spots.length ? spots.map(s => s.forRent) : [true] });
  const addSatelliteSpot = (bounds) => setForm(f => {
    if (f.spots.length >= 8) return f;
    const spots = [...f.spots, { id: Date.now() + Math.random(), bounds, forRent: true }];
    return syncSpots(f, spots);
  });
  const toggleSatelliteSpot = (id) => setForm(f => syncSpots(f, f.spots.map(s => s.id === id ? { ...s, forRent: !s.forRent } : s)));
  const removeSatelliteSpot = (id) => setForm(f => syncSpots(f, f.spots.filter(s => s.id !== id)));

  const setAvailabilityPreset = (preset) => {
    setForm(current => ({
      ...current,
      availability: preset === "custom"
        ? { ...normalizeAvailability(current.availability), preset: "custom" }
        : createAvailabilityPreset(preset, normalizeAvailability(current.availability).timezone),
    }));
  };
  const updateAvailabilityDay = (dayKey, patch) => setForm(current => {
    const availability = normalizeAvailability(current.availability);
    return {
      ...current,
      availability: {
        ...availability,
        preset: "custom",
        weekly: {
          ...availability.weekly,
          [dayKey]: { ...availability.weekly[dayKey], ...patch },
        },
      },
    };
  });
  const updateAvailabilityWindow = (dayKey, index, field, value) => setForm(current => {
    const availability = normalizeAvailability(current.availability);
    const windows = [...availability.weekly[dayKey].windows];
    windows[index] = { ...windows[index], [field]: value };
    return {
      ...current,
      availability: {
        ...availability,
        preset: "custom",
        weekly: {
          ...availability.weekly,
          [dayKey]: { ...availability.weekly[dayKey], windows },
        },
      },
    };
  });
  const addAvailabilityWindow = (dayKey) => setForm(current => {
    const availability = normalizeAvailability(current.availability);
    const windows = [...availability.weekly[dayKey].windows, { start: "17:00", end: "21:00" }];
    return {
      ...current,
      availability: {
        ...availability,
        preset: "custom",
        weekly: {
          ...availability.weekly,
          [dayKey]: { ...availability.weekly[dayKey], enabled: true, windows },
        },
      },
    };
  });
  const removeAvailabilityWindow = (dayKey, index) => setForm(current => {
    const availability = normalizeAvailability(current.availability);
    const windows = availability.weekly[dayKey].windows.filter((_, i) => i !== index);
    return {
      ...current,
      availability: {
        ...availability,
        preset: "custom",
        weekly: {
          ...availability.weekly,
          [dayKey]: { ...availability.weekly[dayKey], enabled: windows.length > 0, windows },
        },
      },
    };
  });
  const copyMondayToWeekdays = () => setForm(current => {
    const availability = normalizeAvailability(current.availability);
    const monday = availability.weekly.mon;
    const weekly = { ...availability.weekly };
    ["tue", "wed", "thu", "fri"].forEach(day => {
      weekly[day] = { enabled: monday.enabled, windows: monday.windows.map(window => ({ ...window })) };
    });
    return { ...current, availability: { ...availability, preset: "custom", weekly } };
  });
  const addAvailabilityException = () => setForm(current => {
    const availability = normalizeAvailability(current.availability);
    // Start tomorrow on the schedule's calendar, not UTC tomorrow. When a
    // Host is travelling, toISOString() can shift the property's day.
    const date = addCalendarDays(dateInScheduleTimezone(availability.timezone), 1);
    if (!date) return current;
    return {
      ...current,
      availability: {
        ...availability,
        exceptions: [...availability.exceptions, {
          id: `exception-${Date.now()}`,
          type: "unavailable",
          startDate: date,
          endDate: date,
          windows: [{ start: "09:00", end: "17:00" }],
        }],
      },
    };
  });
  const updateAvailabilityException = (id, patch) => setForm(current => {
    // A cleared/unparseable native date input must not silently disappear
    // when normalizeAvailability() filters non-ISO exception dates.
    if (("startDate" in patch && !isCalendarDate(patch.startDate))
        || ("endDate" in patch && !isCalendarDate(patch.endDate))) return current;
    const availability = normalizeAvailability(current.availability);
    return {
      ...current,
      availability: {
        ...availability,
        exceptions: availability.exceptions.map(exception => exception.id === id ? { ...exception, ...patch } : exception),
      },
    };
  });
  const removeAvailabilityException = (id) => setForm(current => {
    const availability = normalizeAvailability(current.availability);
    return {
      ...current,
      availability: {
        ...availability,
        exceptions: availability.exceptions.filter(exception => exception.id !== id),
      },
    };
  });

  const useSatelliteSpotPicker = Boolean(hasListingCoordinates(form) && import.meta.env.VITE_GOOGLE_MAPS_API_KEY && !spotMapUnavailable);
  const rentableSpotCount = useSatelliteSpotPicker ? form.spots.filter(spot => spot.forRent).length : form.selectedSpots.filter(Boolean).length;
  const normalizedAvailability = normalizeAvailability(form.availability);
  const exceptionDateValidation = validateHostAvailabilityExceptions(normalizedAvailability);
  const availabilitySummary = formatAvailabilitySummary(normalizedAvailability);
  const listingFeatures = [
    form.covered && "Covered",
    form.cctv && "CCTV",
    form.lighting && "Well-lit",
    form.snowRemoval && "Snow removal",
    form.evCharging && "EV charging",
    form.gated && "Gated",
  ].filter(Boolean);
  const hasPreviewSatelliteSpots = Boolean(
    import.meta.env.VITE_GOOGLE_MAPS_API_KEY
    && hasListingCoordinates(form)
    && Array.isArray(form.spots)
    && form.spots.length > 0
    && form.spots.every(s => s?.bounds && ["north", "south", "east", "west"].every(key => Number.isFinite(Number(s.bounds[key])))),
  );
  const formRateValidation=validatePreviewRates(form.pricing);
  const formPricingError=formRateValidation.message || (formRateValidation.tariff?.rates.hourly>20000 ? 'The hourly price must be no more than $200.' : '');
  const previewIssues = [
    (!form.street.trim() || !form.city.trim() || !form.region.trim()) && { label: "Complete the driveway address", step: 1 },
    !postalCheck.valid && { label: "Enter a valid Canadian postal code (A1A 1A1)", step: 1 },
    !hasListingCoordinates(form) && { label: "Select an address suggestion and confirm the driveway pin", step: 1 },
    hasListingCoordinates(form) && !propertyTimeZone && { label: zoneResult?.key === locationKey && zoneResult.error || "Confirming the property location…", step: 1 },
    !form.ownershipApplicationId && { label: "Upload private ownership proof", step: 2 },
    form.photos.length < 1 && { label: "Add at least one driveway photo", step: 3 },
    rentableSpotCount < 1 && { label: "Mark at least one driveway space as available", step: 4 },
    !hasAnyAvailability(normalizedAvailability) && { label: "Make at least one time available", step: 6 },
    !exceptionDateValidation.valid && { label: exceptionDateValidation.issues[0].error, step: 6 },
    formPricingError && { label: formPricingError, step: 7 },
  ].filter(Boolean);
  const goToStep = nextStep => {
    if (nextStep > step && previewIssues.some(issue => issue.step < nextStep)) return;
    setStep(nextStep);
  };

  const publish = async () => {
    if (publishing) return;
    setPublishError("");
    setUploadProgress("");
    if (!user || user.role !== "host") {
      setPublishError("Please sign in with a Host account before publishing your listing.");
      return;
    }
    if (LEGAL_ACCEPTANCE_QA && !publication.pending && !hostLegalAccepted) {
      setPublishError('Review and accept the Host policies before submitting your application.');
      return;
    }
    if (!publication.pending) {
      if (!form.ownershipApplicationId) {
        setPublishError("Upload private ownership proof before publishing.");
        setStep(2);
        return;
      }
      if (formPricingError) {
        setPublishError(formPricingError);
        setStep(7);
        return;
      }
      if (!form.street.trim() || !form.city.trim() || !form.region.trim() || !postalCheck.valid) {
        setPublishError(postalCheck.error || "Complete the driveway address before publishing.");
        setStep(1);
        return;
      }
      if (!hasListingCoordinates(form)) {
        setPublishError("Select your driveway from the address suggestions and confirm its map pin before publishing.");
        setStep(1); return;
      }
      if (!propertyTimeZone) {
        setPublishError(zoneResult?.key === locationKey && zoneResult.error || "Please wait while we confirm the property location.");
        setStep(1); return;
      }
      // Recompute at submit time: a tab kept open overnight may contain past dates.
      const currentExceptionDates = validateHostAvailabilityExceptions(normalizeAvailability(form.availability));
      if (!currentExceptionDates.valid) {
        setPublishError(currentExceptionDates.issues[0].error);
        setStep(6);
        return;
      }
      if (!form.photos.length) {
        setPublishError("Add at least one driveway photo before publishing.");
        return;
      }
    }
    setPublishing(true);
    try {
      const saved = await publication.publish((photoUrls) => ({
        applicationId: form.ownershipApplicationId,
        ...(LEGAL_ACCEPTANCE_QA ? {legalAcceptance:legalAcceptancePayload(hostLegalAccepted)} : {}),
        title: fullAddress ? "Driveway at " + form.street : "New driveway listing",
        address: fullAddress,
        ...listingPricingWrite({pricing_tariff:tariffFromOptions(form.pricing)},{newListing:true}),
        spaces: rentableSpotCount || 1,
        features: listingFeatures,
        description: form.description || "",
        // Keep the existing listing image schema: new listings now persist
        // short Storage URLs, while historical Base64 listings still render.
        img: photoUrls[0],
        photos: photoUrls,
        lat: form.lat,
        lng: form.lng,
        spots: form.spots.length ? form.spots : Array.from({ length: form.totalSpots }, (_, i) => ({ forRent: form.selectedSpots[i] === true, bounds: null })),
        availability: normalizedAvailability,
      }), form.photos, (index, total) => {
        setUploadProgress(`Uploading photo ${index} of ${total}…`);
      });
      if (publicationRef.current !== publication) return;
      setPublishedDetails(saved);
      for (const url of photoPreviewUrls.current) URL.revokeObjectURL(url);
      photoPreviewUrls.current.clear();
      setSubmitted(true);
    } catch (error) {
      if (publicationRef.current !== publication) return;
      setPublishError(error?.message || "Unable to publish this listing. Please try again.");
    } finally {
      if (publicationRef.current === publication) {
        setPublicationPending(publication.pending);
        setUploadProgress("");
        setPublishing(false);
      }
    }
  };

  const resetAll = () => {
    for (const url of photoPreviewUrls.current) URL.revokeObjectURL(url);
    photoPreviewUrls.current.clear();
    setPhotoError("");
    setUploadProgress("");
    setSubmitted(false); setPublishedDetails(null); setStep(1);
    setForm({ street: "", city: "", region: "", postal: "", ownershipApplicationId: null, photos: [], totalSpots: 3, selectedSpots: [true, true, false], spots: [], price: "", pricing:listingRateOptions(), covered: false, cctv: false, lighting: false, snowRemoval: false, evCharging: false, gated: false, description: "", availability: createAvailabilityPreset("anytime") });
  };

  if (publicationPending && !submitted) {
    return (
      <div style={{padding: 28, maxWidth: 560, margin: "0 auto", fontFamily: "Poppins, sans-serif"}}>
        <h2 style={{color: C.navy}}>Check your application</h2>
        <p>Your previous application has not been confirmed. Check again to safely resume the same request using its uploaded photos.</p>
        <p>Check the result before submitting another application. You can also view your Host Dashboard.</p>
        {LEGAL_ACCEPTANCE_QA && <>
          <p>If the application is already submitted, you can check its result without accepting new policies. If it still needs to be submitted, review and accept the current Host policies before checking again.</p>
          <LegalAgreement checked={hostLegalAccepted} onChange={setHostLegalAccepted} role="host" disabled={publishing} id="pending-host-policy-acceptance"/>
        </>}
        {publishError && <p role="alert" style={{color: C.red}}>{publishError}</p>}
        <Btn variant="amber" onClick={publish} disabled={publishing}>{publishing ? "Checking…" : "Check application"}</Btn>
      </div>
    );
  }

  if (submitted) {
    const rentable = publishedDetails.spaces;
    return (
      <div style={{ padding: 28, textAlign: "center", fontFamily: "'Poppins', sans-serif", maxWidth: 500, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "center" }}>
          <img
            src="/william-v3/web/768px/ParkShare_William_11_Keys_Thumbs_Up-768.webp"
            srcSet="/william-v3/web/480px/ParkShare_William_11_Keys_Thumbs_Up-480.webp 480w, /william-v3/web/768px/ParkShare_William_11_Keys_Thumbs_Up-768.webp 768w, /william-v3/web/1122px/ParkShare_William_11_Keys_Thumbs_Up-1122.webp 1122w"
            sizes="110px"
            alt="William thanking you for your Host application"
            style={{ height: 110, width: "auto", marginBottom: 16 }}
            loading="eager"
            decoding="async"
          />
        </div>
        <h2 style={{ fontFamily: "'Poppins', sans-serif", color: C.navy, fontSize: 26, marginBottom: 8 }}>Application submitted</h2>
        <p style={{ color: C.muted, marginBottom: 24 }}>Your application for <strong>{publishedDetails.address}</strong> has been received. Your listing is not live yet. MyParkShare staff must approve it, and Stripe payment setup must be complete, before it can be published.</p>
        <p><a href="/host-dashboard">View your application and payment setup in the Host Dashboard →</a></p>
        <Btn onClick={resetAll}>Apply for another driveway</Btn>
      </div>
    );
  }

  const steps = [{ label: "Location", num: 1 }, { label: "Verify", num: 2 }, { label: "Photos", num: 3 }, { label: "Spots", num: 4 }, { label: "Details", num: 5 }, { label: "Availability", num: 6 }, { label: "Pricing", num: 7 }, { label: "Preview", num: 8 }];

  return (
    <div style={{ padding: "24px 28px", fontFamily: "'Poppins', sans-serif", maxWidth: 560, margin: "0 auto" }}>
      <h2 style={{ fontFamily: "'Poppins', sans-serif", color: C.navy, fontSize: 22, marginBottom: 6 }}>List your driveway</h2>
      <p style={{ color: C.muted, fontSize: 13, marginBottom: 24 }}>Complete every step to apply. MyParkShare staff must approve your application before your driveway can go live.</p>

      {/* Progress */}
      <div style={{ display: "flex", gap: 0, marginBottom: 10 }}>
        {steps.map((s, i) => (
          <div key={s.num} style={{ flex: 1, display: "flex", alignItems: "center" }}>
            <div style={{ width: 26, height: 26, borderRadius: "50%", background: step >= s.num ? C.navy : C.concrete, color: step >= s.num ? C.white : C.muted, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{step > s.num ? "✓" : s.num}</div>
            {i < steps.length - 1 && <div style={{ flex: 1, height: 2, background: step > s.num ? C.navy : C.concrete, margin: "0 4px" }} />}
          </div>
        ))}
      </div>
      <div style={{ textAlign: "center", fontSize: 12, fontWeight: 700, color: C.navy, marginBottom: 24 }}>Step {step} of {steps.length} · {steps[step-1].label}</div>

      {/* Step 1: Location */}
      {step === 1 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ position: "relative" }}>
            <label style={labelStyle}>Street address</label>
            <input style={inputStyle} placeholder="123 Maple Drive" value={form.street} onChange={e => searchAddress(e.target.value)} />
            {loadingSug && <span style={{ position: "absolute", right: 14, top: 38, fontSize: 12 }}>⏳</span>}
            {suggestions.length > 0 && (
              <div style={{ position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0, background: C.white, border: "1.5px solid "+C.concrete, borderRadius: 10, boxShadow: "0 6px 20px rgba(0,0,0,0.14)", zIndex: 50, overflow: "hidden" }}>
                {suggestions.map((s, i) => (
                  <div key={i} onClick={() => chooseSuggestion(s)} style={{ padding: "10px 12px", borderBottom: i < suggestions.length - 1 ? "1px solid "+C.concrete : "none", cursor: "pointer", fontSize: 13, color: C.navy, display: "flex", gap: 8 }}>
                    <span>📍</span><span>{s.label}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div style={{ display: "flex", gap: 12 }}>
            <div style={{ flex: 1 }}><label style={labelStyle}>City</label><input style={inputStyle} placeholder="Vaughan" value={form.city} onChange={e => update("city", e.target.value)} /></div>
            <div style={{ flex: 1 }}><label style={labelStyle}>Province</label><input style={inputStyle} placeholder="Ontario" value={form.region} onChange={e => update("region", e.target.value)} /></div>
          </div>
          <div>
            <label htmlFor="host-listing-postal-code" style={labelStyle}>Postal code</label>
            <input
              id="host-listing-postal-code" type="text" inputMode="text" autoComplete="postal-code" autoCapitalize="characters"
              style={{ ...inputStyle, maxWidth: 200 }} placeholder="L4J 1A1"
              maxLength={8} value={form.postal} aria-describedby="host-listing-postal-help"
              aria-invalid={Boolean(form.postal.trim()) && !postalCheck.valid}
              onChange={e => update("postal", e.target.value.toUpperCase().slice(0, 8))}
              onBlur={() => { if (postalCheck.valid && form.postal !== postalCheck.normalized) update("postal", postalCheck.normalized); }}
            />
            <p id="host-listing-postal-help" role={form.postal.trim() && !postalCheck.valid ? "alert" : undefined}
              style={{ fontSize: 12, color: form.postal.trim() && !postalCheck.valid ? C.red : C.muted, marginTop: 6 }}>
              {form.postal.trim() && !postalCheck.valid ? postalCheck.error : "Canadian format: A1A 1A1. Postal format is checked; street address is not verified."}
            </p>
          </div>
          {form.street && form.city && form.region && postalCheck.valid && suggestions.length === 0 && (
                <div style={{ background: C.mossLight, border: "1px solid "+C.moss, borderRadius: 10, padding: "10px 14px", fontSize: 12, color: C.moss, fontWeight: 600 }}>Address details entered (not independently verified): {fullAddress}</div>
              )}
              {hasListingCoordinates(form) && import.meta.env.VITE_GOOGLE_MAPS_API_KEY && (
                <div>
                  <label style={labelStyle}>Fine-tune pin location</label>
                  <p style={{ fontSize: 12, color: C.muted, margin: "0 0 8px" }}>Drag the pin if the satellite view doesn't line up with your driveway.</p>
                  <PinAdjustMap lat={form.lat} lng={form.lng} onChange={({ lat, lng }) => setForm(f => ({ ...f, lat, lng, spots: [] }))} />
                </div>
              )}
          {hasListingCoordinates(form) && <p role="status" style={{ color: zoneResult?.error ? C.red : C.muted, fontSize: 12 }}>
            {propertyTimeZone ? `Booking times use ${propertyTimeZone} local time.` : zoneResult?.key === locationKey && zoneResult.error || "Confirming the property location…"}
          </p>}
          {hasListingCoordinates(form) && zoneResult?.key === locationKey && zoneResult.error && <button type="button" onClick={() => setZoneRetry(n => n + 1)}>Check location again</button>}
          {!hasListingCoordinates(form) && <p role="status" style={{ color: C.muted, fontSize: 12 }}>Select your driveway from the address suggestions to place its map pin. If you edit the address, select a matching suggestion again.</p>}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <Btn onClick={() => goToStep(2)} disabled={!form.street.trim() || !form.city.trim() || !form.region.trim() || !postalCheck.valid || !hasListingCoordinates(form) || !propertyTimeZone}>Continue →</Btn>
          </div>
        </div>
      )}

      {/* Step 2: Private ownership proof; approval happens after the complete application is submitted. */}
      {step === 2 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <OwnershipDocumentStep key={`${user.id}:${fullAddress}:${locationKey}`} client={supabase} hostId={user.id} address={fullAddress} lat={form.lat} lng={form.lng}
            applicationId={form.ownershipApplicationId} onUploaded={id => setForm(current => ({...current,ownershipApplicationId:id}))} />
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <Btn variant="pill" onClick={() => setStep(1)}>← Back</Btn>
            <Btn onClick={() => goToStep(3)} disabled={!form.ownershipApplicationId}>Continue →</Btn>
          </div>
        </div>
      )}

      {/* Step 3: Photos */}
      {step === 3 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {photoError && <div role="alert" style={{ background: C.redLight, color: C.red, borderRadius: 8, padding: 11, fontSize: 12 }}>{photoError}</div>}
          <div>
            <label style={{ ...labelStyle, marginBottom: 4 }}>Photos of your driveway ({form.photos.length}/6)</label>
            <p style={{fontSize:12,color:C.muted,lineHeight:1.5,margin:'4px 0 12px'}}>Your driveway photos, full street address and map location are visible to people browsing MyParkShare before they book. Keep gate codes and other private access details out of your public photos.</p>
            <p style={{ fontSize: 12, color: C.muted, lineHeight: 1.55, margin: 0 }}>
              Help Drivers recognize the property and know exactly where to park before they arrive.
            </p>
          </div>

          <div style={{ background: "#EEF6FF", border: "1px solid #C9DDF5", borderRadius: 14, padding: 14 }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 12 }}>
              <span aria-hidden="true" style={{ fontSize: 23, lineHeight: 1 }}>📷</span>
              <div>
                <div style={{ color: C.navy, fontSize: 13, fontWeight: 800, marginBottom: 2 }}>Help Drivers recognize your driveway</div>
                <div style={{ color: C.muted, fontSize: 11, lineHeight: 1.5 }}>
                  Your cover photo should show the house and driveway together from the street so Drivers can quickly confirm they are at the right property.
                </div>
              </div>
            </div>

            <div style={{ position: "relative", borderRadius: 12, overflow: "hidden", border: "1px solid #BFCFE3", background: C.concrete }}>
              <img
                src="/parkshare-driveway-photo-example.webp"
                alt="Example street-to-house driveway photo showing the house and full driveway"
                style={{ width: "100%", height: 190, objectFit: "cover", display: "block" }}
              />
              <span style={{ position: "absolute", top: 10, right: 10, background: C.navy, color: C.white, borderRadius: 7, padding: "5px 8px", fontSize: 10, fontWeight: 800, boxShadow: "0 2px 8px rgba(14,27,46,0.2)" }}>House visible</span>
              <span style={{ position: "absolute", left: 10, bottom: 10, background: C.amber, color: C.navy, borderRadius: 7, padding: "5px 8px", fontSize: 10, fontWeight: 800, boxShadow: "0 2px 8px rgba(14,27,46,0.2)" }}>Driveway entrance</span>
              <span style={{ position: "absolute", right: 10, bottom: 10, background: C.moss, color: C.white, borderRadius: 7, padding: "5px 8px", fontSize: 10, fontWeight: 800, boxShadow: "0 2px 8px rgba(14,27,46,0.2)" }}>Full driveway</span>
            </div>
            <div style={{ marginTop: 10 }}>
              <div style={{ color: C.navy, fontSize: 12, fontWeight: 800 }}>Example: Street-to-house view</div>
              <div style={{ color: C.muted, fontSize: 11, lineHeight: 1.5, marginTop: 3 }}>
                Stand across the street and photograph the entire property and driveway. Make sure the house and driveway entrance are both clearly visible.
              </div>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
            {form.photos.map((p, i) => (
              <div key={`${p.name}-${i}`} style={{ position: "relative", borderRadius: 12, overflow: "hidden", border: i === 0 ? "2px solid "+C.amber : "1.5px solid "+C.concrete, height: 118, background: C.concrete }}>
                <img src={p.url} alt={i === 0 ? "Cover photo: " + p.name : p.name} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                {i === 0 && (
                  <span style={{ position: "absolute", left: 6, top: 6, background: C.amber, color: C.navy, borderRadius: 6, padding: "3px 7px", fontSize: 9, fontWeight: 800 }}>Cover photo</span>
                )}
                <button aria-label={`Remove ${i === 0 ? "cover photo" : `photo ${i + 1}`}`} onClick={() => removePhoto(i)} style={{ position: "absolute", top: 5, right: 5, width: 24, height: 24, borderRadius: "50%", background: "rgba(14,27,46,0.82)", color: C.white, border: "none", fontSize: 14, cursor: "pointer" }}>×</button>
              </div>
            ))}
            {form.photos.length < 6 && (
              <label style={{ minHeight: 118, borderRadius: 12, border: form.photos.length === 0 ? "2px solid "+C.amber : "1.5px dashed "+C.concrete, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, cursor: "pointer", color: C.navy, fontSize: 11, fontWeight: 700, background: C.warmWhite, padding: 10, boxSizing: "border-box", textAlign: "center" }}>
                <span style={{ fontSize: 24 }} aria-hidden="true">📷</span>
                <span>{form.photos.length === 0 ? "Add cover photo" : "Add another photo"}</span>
                {form.photos.length === 0 && <small style={{ color: C.muted, fontSize: 9, fontWeight: 600, lineHeight: 1.35 }}>Street-to-house view<br/><strong style={{ color: C.moss }}>(Required to publish)</strong></small>}
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple style={{ display: "none" }} onChange={e => { addPhotos(e.target.files); e.target.value = ""; }} />
              </label>
            )}
          </div>

          {form.photos.length > 0 && (
            <div style={{ background: C.mossLight, border: "1px solid "+C.moss, borderRadius: 10, padding: "9px 11px", color: C.moss, fontSize: 11, lineHeight: 1.45, fontWeight: 700 }}>
              ✓ Your first photo is the Cover Photo Drivers will see first in search results, listing cards and your listing preview.
            </div>
          )}

          <details style={{ border: "1px solid #C9DDF5", background: "#F4F8FD", borderRadius: 12, overflow: "hidden" }}>
            <summary style={{ cursor: "pointer", listStyle: "none", padding: "11px 13px", color: C.navy, fontSize: 12, fontWeight: 800 }}>
              📋 View photo suggestions
            </summary>
            <div style={{ padding: "0 13px 13px", display: "flex", flexDirection: "column", gap: 10 }}>
              {[
                ["1", "Street-to-house view", "Required", "Show the house, driveway entrance and surrounding property so Drivers know they have arrived at the right location."],
                ["2", "Full driveway view", "Recommended", "Show the complete parking area and all available spaces."],
                ["3", "Parking-space view", "Recommended", "Take a closer photo so Drivers can identify exactly where to park."],
                ["4", "Driveway entrance", "Helpful", "Show curbs, narrow entrances, gates or anything Drivers should watch for when entering."],
                ["5", "Important features", "Optional", "Show EV chargers, covered parking, gates, lighting, security cameras or other advertised features."],
                ["6", "Special instructions", "Optional", "Photograph anything mentioned in your parking instructions, such as which side of the garage to use."],
              ].map(([num, title, status, text]) => (
                <div key={num} style={{ display: "flex", gap: 9, alignItems: "flex-start" }}>
                  <span style={{ width: 22, height: 22, borderRadius: "50%", background: C.amber, color: C.navy, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 800, flexShrink: 0 }}>{num}</span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ color: C.navy, fontSize: 11, fontWeight: 800 }}>{title} <span style={{ color: status === "Required" ? C.red : status === "Recommended" ? C.moss : C.muted }}>({status})</span></div>
                    <div style={{ color: C.muted, fontSize: 10, lineHeight: 1.5, marginTop: 2 }}>{text}</div>
                  </div>
                </div>
              ))}
            </div>
          </details>

          <details open={form.photos.length === 0} style={{ border: "1px solid #C9DDF5", background: "#F4F8FD", borderRadius: 12, overflow: "hidden" }}>
            <summary style={{ cursor: "pointer", listStyle: "none", padding: "11px 13px", color: C.navy, fontSize: 12, fontWeight: 800 }}>
              💡 Photo tips
            </summary>
            <div style={{ padding: "0 13px 13px", display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "7px 10px" }}>
              {[
                "Take photos during daylight",
                "Keep the full driveway visible",
                "Include the house in your cover photo",
                "Avoid blurry or dark photos",
                "Make parking spaces easy to identify",
                "Use recent photos that match the property today",
              ].map(tip => (
                <div key={tip} style={{ color: C.navy, fontSize: 10, lineHeight: 1.4, display: "flex", gap: 5, alignItems: "flex-start" }}>
                  <span style={{ color: C.moss, fontWeight: 900 }}>✓</span><span>{tip}</span>
                </div>
              ))}
            </div>
          </details>

          <div style={{ background: C.amberLight, border: "1px solid "+C.amber, borderRadius: 10, padding: "10px 12px", color: C.muted, fontSize: 10, lineHeight: 1.5 }}>
            <strong style={{ color: C.navy }}>Use your own recent photos whenever possible.</strong> Photos should accurately represent what Drivers will see when they arrive rather than relying on older third-party street imagery.
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <Btn variant="pill" onClick={() => goToStep(2)}>← Back</Btn>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <Btn onClick={() => goToStep(4)} disabled={form.photos.length === 0}>Continue →</Btn>
            </div>
          </div>
          {form.photos.length === 0 && (
            <p style={{ fontSize: 10, color: C.muted, margin: "-7px 0 0", textAlign: "right" }}>
              At least one driveway photo is required to continue.
            </p>
          )}
        </div>
      )}

      {/* Step 4: Spot template */}
      {step === 4 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {useSatelliteSpotPicker ? (
            <SpotMapBoundary onFallback={handleSpotMapUnavailable} fallback={
              <>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <label style={{ ...labelStyle, marginBottom: 0 }}>How many spots does your driveway have?</label>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <button onClick={() => setTotalSpots(form.totalSpots - 1)} style={{ width: 26, height: 26, borderRadius: "50%", border: "1.5px solid "+C.concrete, background: C.white, cursor: "pointer", fontWeight: 700, color: C.navy }}>–</button>
                    <span style={{ fontWeight: 800, color: C.navy, fontSize: 15, minWidth: 14, textAlign: "center" }}>{form.totalSpots}</span>
                    <button onClick={() => setTotalSpots(form.totalSpots + 1)} style={{ width: 26, height: 26, borderRadius: "50%", border: "1.5px solid "+C.concrete, background: C.white, cursor: "pointer", fontWeight: 700, color: C.navy }}>+</button>
                  </div>
                </div>
                <div style={{ background: C.amberLight, border: "1px solid "+C.amber, borderRadius: 10, padding: "10px 14px", fontSize: 12, color: C.navy, fontWeight: 600, margin: "8px 0" }}>⚠️ Couldn't load the satellite photo, so use this simple layout instead.</div>
                <p style={{ fontSize: 12, color: C.muted, margin: 0 }}>Your driveway is gridded into {form.totalSpots} section{form.totalSpots !== 1 ? "s" : ""}. Tap a spot to mark it available for rent — leave the ones you still need for your own car as private.</p>
                <DrivewaySpotMap total={form.totalSpots} selected={form.selectedSpots} onToggle={toggleSpot} />
                <div style={{ fontSize: 12, color: C.navy, fontWeight: 700, textAlign: "center" }}>{form.selectedSpots.filter(Boolean).length} of {form.totalSpots} spots available for rent</div>
              </>
            }>
              <label style={{ ...labelStyle, marginBottom: 0 }}>Mark your parking spots on the aerial photo</label>
              <p style={{ fontSize: 12, color: C.muted, margin: "6px 0" }}>This is the actual satellite view of your driveway at <strong>{fullAddress}</strong>. Choose two opposite corners to mark each space you want to rent out — leave the ones you still need for your own car unmarked or set to private.</p>
              <DrivewaySpotSatelliteMap
                center={{ lat: form.lat, lng: form.lng }}
                spots={form.spots}
                onAddSpot={addSatelliteSpot}
                onToggleSpot={toggleSatelliteSpot}
                onRemoveSpot={removeSatelliteSpot}
                onUnavailable={handleSpotMapUnavailable}
                maxSpots={8}
              />
              <div role="status" style={{ fontSize: 12, color: C.navy, fontWeight: 700, textAlign: "center", marginTop: 10 }}>{form.spots.length ? `${form.spots.filter(spot => spot.forRent).length} of ${form.spots.length} marked spot${form.spots.length !== 1 ? "s" : ""} available for rent` : "No spots marked yet"}</div>
            </SpotMapBoundary>
          ) : (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <label style={{ ...labelStyle, marginBottom: 0 }}>How many spots does your driveway have?</label>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <button onClick={() => setTotalSpots(form.totalSpots - 1)} style={{ width: 26, height: 26, borderRadius: "50%", border: "1.5px solid "+C.concrete, background: C.white, cursor: "pointer", fontWeight: 700, color: C.navy }}>–</button>
                  <span style={{ fontWeight: 800, color: C.navy, fontSize: 15, minWidth: 14, textAlign: "center" }}>{form.totalSpots}</span>
                  <button onClick={() => setTotalSpots(form.totalSpots + 1)} style={{ width: 26, height: 26, borderRadius: "50%", border: "1.5px solid "+C.concrete, background: C.white, cursor: "pointer", fontWeight: 700, color: C.navy }}>+</button>
                </div>
              </div>
              <p style={{ fontSize: 12, color: C.muted, margin: 0 }}>{form.street ? "We couldn't load satellite imagery for your address, so use this simple layout instead. " : "Add your address in step 1 to mark spots on an aerial photo of your actual driveway. For now, use this simple layout: "}your driveway is gridded into {form.totalSpots} section{form.totalSpots !== 1 ? "s" : ""}. Tap a spot to mark it available for rent — leave the ones you still need for your own car as private.</p>
              <DrivewaySpotMap total={form.totalSpots} selected={form.selectedSpots} onToggle={toggleSpot} />
              <div style={{ fontSize: 12, color: C.navy, fontWeight: 700, textAlign: "center" }}>{form.selectedSpots.filter(Boolean).length} of {form.totalSpots} spots available for rent</div>
            </>
          )}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <Btn variant="pill" onClick={() => goToStep(3)}>← Back</Btn>
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <Btn onClick={() => goToStep(5)} disabled={rentableSpotCount === 0}>Continue →</Btn>
            </div>
          </div>
        </div>
      )}

      {/* Step 5: Details */}
      {step === 5 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <ListingFeatureFields form={form} onChange={update} C={C} />
          <div><label style={labelStyle}>Description (optional)</label><textarea style={{ ...inputStyle, resize:"vertical", minHeight:80 }} placeholder="Anything useful for drivers to know…" value={form.description} onChange={e => update("description", e.target.value)} /></div>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems: "center" }}>
            <Btn variant="pill" onClick={() => goToStep(4)}>← Back</Btn>
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <Btn onClick={() => goToStep(6)}>Continue →</Btn>
            </div>
          </div>
        </div>
      )}

      {/* Step 6: Custom availability */}
      {step === 6 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div>
            <h3 style={{ color: C.navy, fontSize: 17, margin: "0 0 4px" }}>When is your driveway available?</h3>
            <p style={{ fontSize: 12, color: C.muted, lineHeight: 1.55, margin: 0 }}>
              Start with a quick preset or customize each day. Drivers will only be able to reserve times that fall inside this schedule.
            </p>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
            {[
              ["anytime", "Anytime", "24/7"],
              ["weekdays", "Weekdays", "Mon–Fri"],
              ["weekends", "Weekends", "Sat–Sun"],
              ["business", "Business hours", "Mon–Fri · 9–5"],
              ["evenings", "Evenings", "Daily · 5–11"],
              ["custom", "Custom schedule", "Choose each day"],
            ].map(([key, title, subtitle]) => {
              const selected = normalizedAvailability.preset === key;
              return (
                <button key={key} type="button" onClick={() => setAvailabilityPreset(key)} style={{
                  textAlign: "left", padding: "11px 12px", borderRadius: 10, cursor: "pointer",
                  border: "2px solid " + (selected ? C.navy : C.concrete),
                  background: selected ? C.amberLight : C.white, color: C.navy,
                  fontFamily: "'Poppins', sans-serif",
                }}>
                  <strong style={{ display: "block", fontSize: 12 }}>{selected ? "✓ " : ""}{title}</strong>
                  <span style={{ display: "block", marginTop: 2, fontSize: 10, color: C.muted }}>{subtitle}</span>
                </button>
              );
            })}
          </div>

          <div style={{ background: C.warmWhite, border: "1px solid " + C.concrete, borderRadius: 12, padding: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 10 }}>
              <div>
                <div style={{ color: C.navy, fontSize: 12, fontWeight: 800 }}>Weekly schedule</div>
                <div style={{ color: C.muted, fontSize: 10 }}>Times use the property's local timezone ({normalizedAvailability.timezone}).</div>
              </div>
              <button type="button" onClick={copyMondayToWeekdays} style={{ border: "1px solid " + C.concrete, background: C.white, color: C.navy, borderRadius: 7, padding: "6px 8px", fontSize: 9, fontWeight: 700, cursor: "pointer" }}>Copy Mon → weekdays</button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
              {AVAILABILITY_DAYS.map(day => {
                const config = normalizedAvailability.weekly[day.key];
                return (
                  <div key={day.key} style={{ borderTop: "1px solid " + C.concrete, paddingTop: 9 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                      <label style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 84, cursor: "pointer" }}>
                        <input type="checkbox" checked={config.enabled} onChange={e => updateAvailabilityDay(day.key, { enabled: e.target.checked, windows: e.target.checked && config.windows.length === 0 ? [{ start: "09:00", end: "17:00" }] : config.windows })} />
                        <span style={{ color: C.navy, fontSize: 12, fontWeight: 800 }}>{day.short}</span>
                      </label>
                      {!config.enabled && <span style={{ fontSize: 11, color: C.muted }}>Not available</span>}
                    </div>

                    {config.enabled && (
                      <div style={{ marginTop: 7, paddingLeft: 24, display: "flex", flexDirection: "column", gap: 7 }}>
                        {config.windows.map((window, index) => (
                          <div key={`${day.key}-${index}`} style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr auto", gap: 6, alignItems: "center" }}>
                            <input type="time" step="900" value={window.start} onChange={e => updateAvailabilityWindow(day.key, index, "start", e.target.value)} style={{ ...inputStyle, padding: "7px 8px", fontSize: 11 }} />
                            <span style={{ color: C.muted, fontSize: 10 }}>to</span>
                            <input type="time" step="900" value={window.end} onChange={e => updateAvailabilityWindow(day.key, index, "end", e.target.value)} style={{ ...inputStyle, padding: "7px 8px", fontSize: 11 }} />
                            <button type="button" aria-label={`Remove ${day.label} time window`} onClick={() => removeAvailabilityWindow(day.key, index)} disabled={config.windows.length === 1} style={{ width: 28, height: 28, borderRadius: "50%", border: 0, background: C.concrete, color: C.navy, cursor: config.windows.length === 1 ? "default" : "pointer", opacity: config.windows.length === 1 ? 0.4 : 1 }}>×</button>
                          </div>
                        ))}
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          <button type="button" onClick={() => addAvailabilityWindow(day.key)} style={{ border: 0, background: "none", color: C.navy, fontSize: 10, fontWeight: 800, textDecoration: "underline", cursor: "pointer" }}>+ Add another time</button>
                          <button type="button" onClick={() => updateAvailabilityDay(day.key, { enabled: true, windows: [{ start: "00:00", end: "23:59" }] })} style={{ border: 0, background: "none", color: C.moss, fontSize: 10, fontWeight: 800, textDecoration: "underline", cursor: "pointer" }}>Make all day</button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div style={{ border: "1px solid " + C.concrete, borderRadius: 12, padding: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <div>
                <div style={{ color: C.navy, fontSize: 12, fontWeight: 800 }}>Special dates & exceptions</div>
                <div style={{ color: C.muted, fontSize: 10, marginTop: 2 }}>Block a vacation, open a special date, or use different hours. Choose dates from today through {exceptionDateValidation.latest || "the next 12 calendar months"}, in this driveway's local time.</div>
              </div>
              <button type="button" onClick={addAvailabilityException} style={{ border: 0, borderRadius: 8, padding: "7px 9px", background: C.navy, color: C.white, fontFamily: "'Poppins', sans-serif", fontSize: 10, fontWeight: 800, cursor: "pointer" }}>+ Add exception</button>
            </div>

            {normalizedAvailability.exceptions.length === 0 ? (
              <div style={{ marginTop: 10, color: C.muted, fontSize: 11 }}>No special dates added.</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 12 }}>
                {normalizedAvailability.exceptions.map(exception => (
                  <div key={exception.id} style={{ background: C.warmWhite, border: "1px solid " + C.concrete, borderRadius: 10, padding: 10 }}>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                      <label style={labelStyle}>From<input type="date" min={exceptionDateValidation.today || undefined} max={exceptionDateValidation.latest || undefined} style={{ ...inputStyle, marginTop: 4, padding: "7px 8px", fontSize: 11 }} value={exception.startDate} onChange={e => updateAvailabilityException(exception.id, { startDate: e.target.value, endDate: exception.endDate < e.target.value ? e.target.value : exception.endDate })} /></label>
                      <label style={labelStyle}>To<input type="date" min={exception.startDate > (exceptionDateValidation.today || "") ? exception.startDate : (exceptionDateValidation.today || undefined)} max={exceptionDateValidation.latest || undefined} style={{ ...inputStyle, marginTop: 4, padding: "7px 8px", fontSize: 11 }} value={exception.endDate} onChange={e => updateAvailabilityException(exception.id, { endDate: e.target.value })} /></label>
                    </div>
                    {!validateHostExceptionDates(exception, exceptionDateValidation.today).valid && (
                      <p role="alert" style={{ color: C.red, fontSize: 11, fontWeight: 700, margin: "6px 0" }}>
                        {validateHostExceptionDates(exception, exceptionDateValidation.today).error}
                      </p>
                    )}
                    <label style={{ ...labelStyle, marginTop: 8 }}>On these dates
                      <select style={{ ...inputStyle, marginTop: 4, padding: "7px 8px", fontSize: 11 }} value={exception.type} onChange={e => updateAvailabilityException(exception.id, { type: e.target.value })}>
                        <option value="unavailable">Not available</option>
                        <option value="available-all-day">Available all day</option>
                        <option value="custom">Use special hours</option>
                      </select>
                    </label>
                    {exception.type === "custom" && (
                      <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", gap: 6, alignItems: "center", marginTop: 8 }}>
                        <input type="time" step="900" value={exception.windows?.[0]?.start || "09:00"} onChange={e => updateAvailabilityException(exception.id, { windows: [{ start: e.target.value, end: exception.windows?.[0]?.end || "17:00" }] })} style={{ ...inputStyle, padding: "7px 8px", fontSize: 11 }} />
                        <span style={{ color: C.muted, fontSize: 10 }}>to</span>
                        <input type="time" step="900" value={exception.windows?.[0]?.end || "17:00"} onChange={e => updateAvailabilityException(exception.id, { windows: [{ start: exception.windows?.[0]?.start || "09:00", end: e.target.value }] })} style={{ ...inputStyle, padding: "7px 8px", fontSize: 11 }} />
                      </div>
                    )}
                    <button type="button" onClick={() => removeAvailabilityException(exception.id)} style={{ marginTop: 8, border: 0, background: "none", color: C.red, fontSize: 10, fontWeight: 800, textDecoration: "underline", cursor: "pointer" }}>Remove exception</button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ background: C.mossLight, border: "1px solid " + C.moss, borderRadius: 10, padding: "10px 12px" }}>
            <div style={{ color: C.moss, fontSize: 10, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.05em" }}>Availability summary</div>
            <div style={{ color: C.navy, fontSize: 12, fontWeight: 700, marginTop: 3 }}>{availabilitySummary}</div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <Btn variant="pill" onClick={() => goToStep(5)}>← Back</Btn>
            <Btn onClick={() => goToStep(7)} disabled={!hasAnyAvailability(normalizedAvailability) || !exceptionDateValidation.valid}>Continue →</Btn>
          </div>
        </div>
      )}

      {/* Step 7: Pricing */}
      {step === 7 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <HostPricingPanel value={form.pricing} onChange={value=>update("pricing",value)} newListing />
          <div style={{ display:"flex", justifyContent:"space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <Btn variant="pill" onClick={() => goToStep(6)}>← Back</Btn>
            <Btn variant="amber" disabled={Boolean(formPricingError)} onClick={() => { setPublishError(""); goToStep(8); }}>Preview listing →</Btn>
          </div>
        </div>
      )}

      {/* Step 8: Driver-facing listing preview */}

      {step === 8 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div role="status" style={{ background: C.amberLight, border: "1.5px solid " + C.amber, borderRadius: 12, padding: "12px 14px", color: C.navy }}>
            <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 3 }}>👀 Preview mode — your listing is not live yet</div>
            <div style={{ fontSize: 12, lineHeight: 1.5, color: C.muted }}>Review the same listing details Drivers will use to decide whether to book. Your listing stays private after you submit. MyParkShare staff must approve it before it can go live. Send your completed application using <strong style={{ color: C.navy }}>Submit application</strong>.</div>
          </div>

          {previewIssues.length > 0 && (
            <div role="alert" style={{ background: C.redLight, border: "1px solid " + C.red, borderRadius: 12, padding: "12px 14px" }}>
              <div style={{ color: C.red, fontWeight: 800, fontSize: 13, marginBottom: 8 }}>{previewIssues.length} item{previewIssues.length === 1 ? "" : "s"} need attention before you can publish</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {previewIssues.map(issue => (
                  <button key={issue.label} onClick={() => setStep(issue.step)} style={{ border: 0, background: "transparent", padding: 0, color: C.navy, fontFamily: "'Poppins', sans-serif", fontSize: 12, fontWeight: 700, textAlign: "left", cursor: "pointer", textDecoration: "underline" }}>→ {issue.label}</button>
                ))}
              </div>
            </div>
          )}

          {/* The card below intentionally reuses MyParkShare's Driver-facing visual primitives. */}
          <div style={{ background: C.white, border: "1px solid " + C.concrete, borderRadius: 16, overflow: "hidden", boxShadow: "0 8px 24px rgba(14,27,46,0.10)" }}>
            <div style={{ padding: "14px 16px", borderBottom: "1px solid " + C.concrete, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <div>
                <div style={{ fontSize: 10, color: C.muted, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em" }}>Driver view</div>
                <div style={{ color: C.navy, fontSize: 13, fontWeight: 800 }}>Your MyParkShare listing</div>
              </div>
              <button onClick={() => setStep(1)} style={{ background: C.warmWhite, border: "1px solid " + C.concrete, color: C.navy, borderRadius: 8, padding: "6px 10px", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "'Poppins', sans-serif" }}>Edit location</button>
            </div>

            <div style={{ padding: 16 }}>
              {/* Photos */}
              <div style={{ marginBottom: 18 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <div style={{ fontSize: 11, color: C.muted, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.05em" }}>Photos</div>
                  <button onClick={() => goToStep(3)} style={{ background: "none", border: 0, color: C.navy, fontSize: 11, fontWeight: 700, textDecoration: "underline", cursor: "pointer" }}>Edit</button>
                </div>
                {form.photos.length > 0 ? (
                  <>
                    <div style={{ borderRadius: 14, overflow: "hidden", height: 210, background: C.concrete, marginBottom: 8 }}>
                      <img src={form.photos[0].url} alt={`Driveway at ${fullAddress || "your property"}`} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                    </div>
                    {form.photos.length > 1 && (
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 7 }}>
                        {form.photos.slice(1).map((photo, i) => (
                          <div key={`${photo.name}-${i}`} style={{ borderRadius: 9, overflow: "hidden", height: 74, background: C.concrete }}>
                            <img src={photo.url} alt={`Driveway photo ${i + 2}`} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <div style={{ height: 150, borderRadius: 12, border: "1.5px dashed " + C.concrete, background: C.warmWhite, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: C.muted, gap: 6 }}>
                    <span style={{ fontSize: 34 }} aria-hidden="true">🏠</span>
                    <span style={{ fontSize: 12, fontWeight: 700 }}>No driveway photos uploaded</span>
                  </div>
                )}
              </div>

              {/* Driver listing header */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 6 }}>
                <h3 style={{ fontFamily: "'Poppins', sans-serif", color: C.navy, fontSize: 20, lineHeight: 1.3, margin: 0, flex: 1 }}>{form.street ? `Driveway at ${form.street}` : "New driveway listing"}</h3>
                {!formPricingError ? <PriceTag pricingTariff={formRateValidation.tariff} size="lg" /> : <span style={{ color: C.red, fontSize: 11, fontWeight: 800 }}>Invalid rate</span>}
              </div>
              <p style={{ color: C.muted, fontSize: 12, lineHeight: 1.5, margin: "0 0 12px" }}>📍 {fullAddress || "Address not completed"}</p>

              <div style={{ background: C.mossLight, border: "1px solid " + C.moss, borderRadius: 9, padding: "8px 10px", marginBottom: 12, color: C.moss, fontSize: 11, fontWeight: 800 }}>
                🟢 {rentableSpotCount} spot{rentableSpotCount === 1 ? "" : "s"} configured as available for rent
              </div>

              {/* Features */}
              <div style={{ marginBottom: 16 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <div style={{ fontSize: 11, color: C.muted, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.05em" }}>Driveway features</div>
                  <button onClick={() => goToStep(5)} style={{ background: "none", border: 0, color: C.navy, fontSize: 11, fontWeight: 700, textDecoration: "underline", cursor: "pointer" }}>Edit</button>
                </div>
                {listingFeatures.length > 0 ? (
                  <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>{listingFeatures.map(feature => <Badge key={feature}>{feature}</Badge>)}</div>
                ) : (
                  <div style={{ fontSize: 12, color: C.muted }}>No optional driveway features selected.</div>
                )}
              </div>

              <div style={{ background: C.warmWhite, border: "1px solid " + C.concrete, borderRadius: 10, padding: "11px 13px", marginBottom: 16 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                  <div>
                    <div style={{ fontSize: 10, color: C.muted, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 3 }}>Availability</div>
                    <div style={{ color: C.navy, fontSize: 13, fontWeight: 700 }}>{availabilitySummary}</div>
                    {normalizedAvailability.exceptions.length > 0 && <div style={{ color: C.muted, fontSize: 10, marginTop: 3 }}>{normalizedAvailability.exceptions.length} special date exception{normalizedAvailability.exceptions.length === 1 ? "" : "s"} configured</div>}
                  </div>
                  <button onClick={() => goToStep(6)} style={{ background: "none", border: 0, color: C.navy, fontSize: 11, fontWeight: 700, textDecoration: "underline", cursor: "pointer" }}>Edit</button>
                </div>
              </div>

              {form.description ? (
                <p style={{ color: C.navy, fontSize: 13, lineHeight: 1.6, margin: "0 0 18px" }}>{form.description}</p>
              ) : (
                <p style={{ color: C.muted, fontSize: 12, lineHeight: 1.6, margin: "0 0 18px", fontStyle: "italic" }}>No additional parking instructions or description provided.</p>
              )}

              {/* Spaces */}
              <div style={{ borderTop: "1px solid " + C.concrete, paddingTop: 16, marginBottom: 18 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <div>
                    <div style={{ fontSize: 11, color: C.muted, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.05em" }}>Available driveway spaces</div>
                    <div style={{ fontSize: 12, color: C.navy, fontWeight: 700, marginTop: 2 }}>{rentableSpotCount} of {form.totalSpots} spot{form.totalSpots === 1 ? "" : "s"} for rent</div>
                  </div>
                  <button onClick={() => goToStep(4)} style={{ background: "none", border: 0, color: C.navy, fontSize: 11, fontWeight: 700, textDecoration: "underline", cursor: "pointer" }}>Edit</button>
                </div>

                {hasPreviewSatelliteSpots ? (
                  <SpotMapBoundary fallback={<DrivewaySpotPreview total={form.totalSpots} selected={form.selectedSpots} />}>
                    <ListingSatelliteView lat={Number(form.lat)} lng={Number(form.lng)} spots={form.spots} height={280} />
                  </SpotMapBoundary>
                ) : (
                  <DrivewaySpotPreview total={form.totalSpots} selected={form.selectedSpots} />
                )}

                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 7, marginTop: 10 }}>
                  {Array.from({ length: form.totalSpots }, (_, i) => {
                    const available = !!form.selectedSpots[i];
                    const label = String.fromCharCode(65 + i);
                    return (
                      <div key={label} style={{ border: "1px solid " + (available ? C.moss : C.concrete), background: available ? C.mossLight : C.warmWhite, borderRadius: 8, padding: "7px 9px", fontSize: 11, color: available ? C.moss : C.muted, fontWeight: 800 }}>
                        Spot {label} · {available ? "Available" : "Not for rent"}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Host card, using information already available to the app. */}
              <div style={{ background: C.warmWhite, border: "1px solid " + C.concrete, borderRadius: 10, padding: "12px 14px", display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: "50%", background: C.navy, color: C.white, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }} aria-hidden="true">🏠</div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 13, color: C.navy }}>{user?.name || "MyParkShare Host"}</div>
                  <div style={{ fontSize: 11, color: C.muted }}>Host · {rentableSpotCount} space{rentableSpotCount === 1 ? "" : "s"}</div>
                </div>
              </div>
            </div>
          </div>

          {LEGAL_ACCEPTANCE_QA && !publicationPending && <LegalAgreement checked={hostLegalAccepted} onChange={setHostLegalAccepted} role="host" disabled={publishing} id="host-policy-acceptance"/>}
          {publishError && <div role="alert" style={{ color: C.red, fontSize: 12.5, fontWeight: 700 }}>{publishError}</div>}
          {uploadProgress && <div role="status" style={{ color: C.moss, fontSize: 12.5, fontWeight: 700 }}>{uploadProgress}</div>}

          <div style={{ position: "sticky", bottom: 0, zIndex: 20, margin: "0 -28px -24px", padding: "12px 28px calc(12px + env(safe-area-inset-bottom, 0px))", background: "rgba(250,247,240,0.97)", borderTop: "1px solid " + C.concrete, boxShadow: "0 -6px 18px rgba(14,27,46,0.08)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <Btn variant="pill" disabled={publishing} onClick={() => goToStep(7)}>← Back to edit</Btn>
            <Btn variant="amber" onClick={publish} disabled={previewIssues.length > 0 || publishing || LEGAL_ACCEPTANCE_QA && !publicationPending && !hostLegalAccepted}>{publishing ? "Submitting…" : "Submit application"}</Btn>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── My Bookings ──────────────────────────────────────────────────────────────
function clientBookingWindow(booking) {
  let start;
  const canonical = booking.scheduled_starts_at ? new Date(booking.scheduled_starts_at) : null;
  if (canonical && Number.isFinite(canonical.getTime())) {
    start = canonical;
  } else {
  const dateOnly = String(booking.booking_date || "").match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  if (dateOnly && booking.start_hour !== null && booking.start_hour !== undefined && booking.start_hour !== "") {
    const hour = Number(booking.start_hour);
    const hh = String(Math.floor(hour)).padStart(2, "0");
    const mm = String(Math.round((hour % 1) * 60)).padStart(2, "0");
    start = new Date(`${dateOnly}T${hh}:${mm}:00Z`);
  } else {
    start = new Date(booking.paid_at || booking.created_at);
  }
  }
  const end = new Date(start.getTime() + Number(booking.hours || 0) * 3600 * 1000);
  return { start, end };
}

function clientBookingDisplay(start, scheduled, end = start, propertyTimeZone = null) {
  let timeZone = propertyTimeZone || "UTC";
  let verifiedZone = Boolean(propertyTimeZone);
  try { new Intl.DateTimeFormat("en-CA", { timeZone }).format(0); }
  catch { timeZone = "UTC"; verifiedZone = false; }
  const dateOptions = { year: "numeric", month: "short", day: "numeric" };
  const timeOptions = { hour: "numeric", minute: "2-digit", hour12: true };
  if (timeZone) {
    dateOptions.timeZone = timeZone;
    timeOptions.timeZone = timeZone;
  }
  return {
    date: start.toLocaleDateString("en-CA", dateOptions),
    endDate: start.toLocaleDateString("en-CA", dateOptions) === end.toLocaleDateString("en-CA", dateOptions)
      ? null : end.toLocaleDateString("en-CA", dateOptions),
    startTime: start.toLocaleTimeString("en-CA", timeOptions),
    endTime: end.toLocaleTimeString("en-CA", timeOptions),
    timeZoneLabel: verifiedZone ? `${timeZone} local time` : "UTC (property time zone unavailable)",
  };
}

async function requestBookingCancellation(bookingId, reason, expectedAccountId, isContextCurrent = () => false, cancellationDeadline) {
  if (!validId(bookingId) || !expectedAccountId) throw new Error("Choose a booking while signed in.");
  if (!isContextCurrent()) return null;
  const initialDeadlineError = cancellationDeadlineError(cancellationDeadline);
  if (initialDeadlineError) throw new Error(initialDeadlineError);
  let { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (!isContextCurrent()) return null;
  let session = sessionData?.session;
  if (session?.user?.id && session.user.id !== expectedAccountId) throw new Error("Your account changed. Reopen this booking before cancelling.");
  if (sessionError || !session?.access_token) {
    const { data: refreshedData, error: refreshError } = await supabase.auth.refreshSession();
    if (!isContextCurrent()) return null;
    if (refreshError) throw refreshError;
    session = refreshedData?.session;
  }
  if (!session?.access_token || session.user?.id !== expectedAccountId) throw new Error("Your session changed or expired. Please sign in and reopen this booking.");
  if (!isContextCurrent()) return null;

  // The API remains responsible for authorization, eligibility and refund
  // idempotency. This guard prevents a new POST from an obsolete UI intent.
  const finalDeadlineError = cancellationDeadlineError(cancellationDeadline);
  if (finalDeadlineError) throw new Error(finalDeadlineError);
  const response = await fetch("/api/cancel-booking", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify(typeof reason === "object" ? { bookingId, ...reason } : { bookingId, reason }),
  });
  const data = await response.json().catch(() => ({}));
  if (!isContextCurrent()) return null;
  if (!response.ok) throw new Error(data.error || "Couldn't cancel this booking.");
  return data;
}

function useBookingCancellation(user, reason, onCancelled) {
  const accountId = user?.id || null;
  const [context, setContext] = useState(() => ({ accountId, request: null, notice: "", revision: 0 }));
  let current = context;
  if (context.accountId !== accountId) {
    if (context.request) context.request.token.active = false;
    current = { accountId, request: null, notice: "", revision: context.revision + 1 };
    setContext(current);
  }
  const latest = useRef(current);
  latest.current = current;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (latest.current.request) latest.current.request.token.active = false;
    };
  }, []);
  const isCurrent = token => mounted.current && token?.active && latest.current.accountId === accountId && latest.current.request?.token === token;
  const replace = next => { latest.current = next; setContext(next); };
  const open = booking => {
    if (!mounted.current || latest.current !== current || !accountId || !validId(booking?.rawId) || current.request?.token.pending) return;
    if (current.request) current.request.token.active = false;
    // Retain only immutable confirmation fields, record ID and optional deadline.
    const target = { rawId: booking.rawId, driver: booking.driver, listing: { title: booking.listing?.title }, cancellationDeadline: booking.cancellationDeadline, cancellationPolicyVersion: booking.cancellationPolicyVersion };
    replace({ accountId, request: { target, token: { active: true, pending: false }, error: "" }, notice: "", revision: current.revision + 1 });
  };
  const close = () => {
    const token = current.request?.token;
    if (!isCurrent(token) || token.pending) return;
    token.active = false;
    replace({ ...latest.current, request: null, revision: latest.current.revision + 1 });
  };
  const confirm = async selectedReason => {
    const request = current.request, token = request?.token;
    if (!isCurrent(token) || token.pending) return;
    // Lock before the first await, including clicks before React re-renders.
    token.pending = true;
    const patch = error => {
      if (isCurrent(token)) replace({ ...latest.current, request: { ...latest.current.request, error } });
    };
    patch("");
    try {
      const bookingId = request.target.rawId;
      const result = await requestBookingCancellation(bookingId, selectedReason || reason, accountId, () => isCurrent(token), request.target.cancellationDeadline);
      if (!isCurrent(token) || !result) return;
      onCancelled(bookingId, result);
      token.active = false;
      replace({ ...latest.current, request: null, notice: result.message || "Cancellation received.", revision: latest.current.revision + 1 });
    } catch (error) {
      patch(error?.message || "Couldn't cancel this booking.");
    } finally {
      token.pending = false;
      if (isCurrent(token)) patch(latest.current.request.error);
    }
  };
  return { target: current.request?.target || null, busy: Boolean(current.request?.token.pending), error: current.request?.error || "",
    notice: current.notice, requestKey: current.revision, open, close, confirm };
}

function CancellationModal({ title, actor, busy, error, onClose, onConfirm, cancellationDeadline, cancellationPolicyVersion }) {
  const [reasonCode, setReasonCode] = useState("");
  const [explanation, setExplanation] = useState("");
  const [, refreshDeadline] = useState(0);
  useEffect(() => {
    if (busy || !Number.isFinite(cancellationDeadline)) return;
    let timer;
    const schedule = () => {
      const remaining = cancellationDeadline - Date.now() + 1;
      if (remaining > 0) timer = window.setTimeout(refresh, Math.min(remaining, 2147483647));
    };
    const refresh = () => {
      window.clearTimeout(timer);
      refreshDeadline(value => value + 1);
      schedule();
    };
    schedule();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [cancellationDeadline, busy]);
  const reasons = CANCELLATION_REASONS[actor] || [];
  const selectedReason = reasons.find(reason => reason.code === reasonCode);
  const needsExplanation = selectedReason?.explanation;
  const noticeLabel = cancellationNoticeLabel(cancellationPolicyVersion);
  const policyError = actor === "driver" && !noticeLabel ? "This booking's accepted cancellation terms need MyParkShare support review." : "";
  const deadlineError = busy ? "" : policyError || cancellationDeadlineError(cancellationDeadline);
  const deadlineNotice = policyError || (!deadlineError ? "" : actor === "host"
    ? "Host cancellations must be requested before the booking starts. Contact support for help with this booking."
    : Number.isFinite(cancellationDeadline)
      ? `Driver cancellations need at least ${noticeLabel} of notice for an automatic refund. Contact support for help with this booking.`
      : deadlineError);
  return (
    <Modal title={title} onClose={onClose}>
      {busy ? <p role="status" style={{ color: C.navy, fontSize: 13 }}>Checking your cancellation request. Please wait for confirmation.</p> : deadlineError ? <div role="alert" style={{ color: C.red, fontSize: 13, marginBottom: 12 }}>{deadlineNotice}</div> : <>
      <p style={{ color: C.navy, fontSize: 13, lineHeight: 1.6, marginTop: 0 }}>
        {selectedReason?.payer === "review" ? "Your report will go to MyParkShare support for review. Selecting this reason does not cancel the booking or issue a refund." : actor === "host"
          ? "The Driver will receive a full refund, including the MyParkShare service fee."
          : `Because this scheduled booking starts at least ${noticeLabel} from now, you'll receive a full refund, including the MyParkShare service fee.`}
      </p>
      <label style={{display:"block",fontSize:13}}>Cancellation reason
        <select value={reasonCode} disabled={busy} onChange={event => setReasonCode(event.target.value)} style={{display:"block",width:"100%",minHeight:44,margin:"8px 0"}}>
          <option value="">Choose a reason</option>
          {reasons.map(reason => <option key={reason.code} value={reason.code}>{reason.label}</option>)}
        </select>
      </label>
      {(needsExplanation || selectedReason?.payer === "review") && <label style={{display:"block",fontSize:13}}>Explanation{needsExplanation ? " (required)" : " (optional)"}
        <textarea value={explanation} maxLength={1000} disabled={busy} onChange={event => setExplanation(event.target.value)} style={{display:"block",width:"100%",boxSizing:"border-box",minHeight:70,margin:"8px 0"}} />
      </label>}
      {selectedReason && <p style={{fontSize:12,lineHeight:1.55}}>{selectedReason.payer === "review" ? "MyParkShare must verify the problem before deciding who covers the processing fee. This submits a support request; your booking remains active." : selectedReason.payer === "host" ? "The Host covers Stripe’s original processing fee. A MyParkShare exception requires staff approval." : "MyParkShare covers the original Stripe processing fee for this eligible free cancellation."}</p>}
      {selectedReason?.payer !== "review" && <p style={{ color: C.muted, fontSize: 12, lineHeight: 1.55 }}>Stripe usually returns card refunds within 5–10 business days.</p>}
      </>}
      {error && !deadlineError && <div role="alert" style={{ color: C.red, fontSize: 12, marginBottom: 12 }}>{error}</div>}
      <div style={{ display: "flex", gap: 10 }}>
        <Btn variant="ghost" onClick={onClose} disabled={busy}>Keep booking</Btn>
        <Btn variant="outline" full onClick={() => onConfirm({reasonCode, explanation})} disabled={Boolean(busy || deadlineError || !selectedReason || needsExplanation && explanation.trim().length < 3)}>{busy ? "Submitting…" : selectedReason?.payer === "review" ? "Request support review" : "Confirm cancellation"}</Btn>
      </div>
    </Modal>
  );
}

function MyBookingsView({ onMessage, onExtend, onNavigateToParking, onChangeNavigationApp, user, highlightBookingId }) {
  const [dbBookings, setDbBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [bookingReload, setBookingReload] = useState(0);
  const [expandedPastBookings, setExpandedPastBookings] = useState({});
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const highlightRef = useRef(null);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    let active = true;
    setDbBookings([]);
    setLoadError("");
    setLoading(true);
    supabase.auth.getSession().then(async ({ data: { session } }) => {
        if (!active) return;
        let data = null;
        let error = null;
        try {
          if (!session?.access_token || session.user?.id !== user.id) throw new Error("Session changed");
          const response = await fetch("/api/account-bookings?view=driver", {
            headers: { Authorization: `Bearer ${session.access_token}` },
            signal: controller.signal,
            cache: "no-store",
          });
          if (!response.ok) throw new Error("Bookings unavailable");
          const payload = await response.json();
          data = payload.bookings;
        } catch (err) { error = err; }
        if (!active) return;
        setLoading(false);
        if (error || !Array.isArray(data)) {
          setLoadError("We couldn't load your bookings right now. Please try again.");
          return;
        }
        const now = Date.now();
        setDbBookings(
          data.map(row => {
            const window = clientBookingWindow(row);
            const cancelled = ["cancelled", "canceled", "refunded", "payment_failed"].includes(String(row.status).toLowerCase());
            const completed = !cancelled && (row.status === "completed" || window.end.getTime() <= now);
            const active = !cancelled && !completed && window.start.getTime() <= now && now < window.end.getTime();
            const refundInFlight = Number(row.refund_pending_amount) > 0 || ["pending", "requires_action"].includes(String(row.refund_status || "").toLowerCase());
            const refundPending = Boolean(row.cancellation_requested_at) && (refundInFlight || row.refund_total_amount == null && row.refund_status === "succeeded");
            const refundReviewRequired = Number(row.refund_total_amount) > 0 && Number(row.refund_total_amount) < Number(row.total) || !row.cancellation_requested_at && refundInFlight;
            const scheduled = Boolean(String(row.booking_date || "").match(/^\d{4}-\d{2}-\d{2}/) && row.start_hour !== null && row.start_hour !== undefined && row.start_hour !== "");
            const display = clientBookingDisplay(window.start, scheduled, window.end, row.property_time_zone);
            const cancellationNotice = bookingCancellationNoticeMs(row);
            return ({
            id: "db-" + row.id,
            rawId: row.id, // kept unprefixed so it can be matched against
                            // ?view_booking={booking.id} links from emails,
                            // which carry the raw bookings.id, not this
                            // component's "db-"-prefixed local id.
            listing: {
              id: "db-" + row.listing_id,
              title: row.listings?.title || "Driveway",
              address: row.listings?.address || "",
              img: "🏠",
              photos: [],
              lat: row.listings?.lat,
              lng: row.listings?.lng,
              spots: row.listings?.spots || [],
              spaces: row.listings?.spaces || 1,
              description: row.listings?.description || "",
              host: row.listings?.profiles?.name || "Host",
              hostImg: "🧑",
              bookingId: row.id,
            },
            date: display.date,
            endDate: display.endDate,
            pricingSummary: bookingPricingSummary(row),
            startTime: display.startTime,
            endTime: display.endTime,
            timeZoneLabel: display.timeZoneLabel,
            duration: row.hours + " hr" + (row.hours === 1 ? "" : "s"),
            bookingStart: window.start.toISOString(),
            bookingEnd: window.end.toISOString(),
            bookingIsScheduled: scheduled,
            propertyTimeZone: row.property_time_zone || null,
            cancellationDeadline: cancellationNotice === null ? NaN : window.start.getTime() - cancellationNotice,
            cancellationPolicyVersion: row.cancellation_policy_version || null,
            spotLabel: row.spot_label || "",
            total: row.charged_total ?? row.total,
            vehicle: {
              vehicleType: row.vehicle_type || "",
              vehicleMake: row.vehicle_make || "",
              vehicleModel: row.vehicle_model || "",
              vehicleColour: row.vehicle_colour || "",
              licensePlate: row.license_plate || "",
            },
            event: bookingEventFromRow(row),
            status: cancelled ? "Cancelled" : refundPending ? "Cancellation pending" : completed ? "Completed" : active ? "Active" : "Upcoming",
            active,
            canReview: completed,
            refundReviewRequired,
            canCancel: cancellationNotice !== null && !(Number(row.refund_total_amount) > 0) && !refundInFlight && !cancelled && !completed && !active && scheduled && window.start.getTime() - now >= cancellationNotice,
          });})
        );
        for (const row of data) {
          if (!["confirmed", "completed"].includes(String(row.status))) continue;
          fetchPrivateCoverDataUrl(row.listing_id, row.id, session.access_token, controller.signal)
            .then(image => {
              if (active && image) setDbBookings(prev => prev.map(b => b.rawId === row.id
                ? { ...b, listing: { ...b.listing, img: image } } : b));
            }).catch(() => {});
        }
      }).catch(() => {
        if (!active) return;
        setDbBookings([]);
        setLoading(false);
        setLoadError("We couldn't load your bookings right now. Please try again.");
      });
    return () => { active = false; controller.abort(); };
  }, [user?.id, bookingReload]);

  // Scroll to and briefly highlight the booking a "View My Reservation"
  // email link pointed at, once it's actually loaded.
  useEffect(() => {
    if (highlightBookingId && highlightRef.current) {
      highlightRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [highlightBookingId, dbBookings]);

  const hasDateFilter = Boolean(fromDate || toDate);
  const invalidDateRange = Boolean(fromDate && toDate && fromDate > toDate);
  const bookings = dbBookings.filter(booking => matchesBookingDateRange(booking, fromDate, toDate));
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewed, setReviewed] = useState({});

  const { target: cancelTarget, busy: cancelBusy, error: cancelError, notice: cancelNotice,
    requestKey: cancellationKey, open: openCancellation, close: closeCancellation,
    confirm: cancelDriverBooking } = useBookingCancellation(user, "Cancelled by Driver", (bookingId, result) => {
      if (result.reviewRequired) return;
      const nextStatus = result.bookingStatus === "refunded" ? "Cancelled" : "Cancellation pending";
      setDbBookings(prev => prev.map(b => b.rawId === bookingId ? { ...b, status: nextStatus, canCancel: result.reviewRequired ? b.canCancel : false } : b));
    });

  return (
    <div className="ps-driver-bookings" style={{ padding: "24px 20px", fontFamily: "'Poppins', sans-serif", maxWidth: 680, margin: "0 auto" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 20 }}>
        <h2 style={{ fontFamily: "'Poppins', sans-serif", color: C.navy, fontSize: 22, margin: 0 }}>My bookings</h2>
        <button type="button" disabled={loading || !user?.id} onClick={() => setBookingReload(value => value + 1)}
          style={{ minHeight: 44, padding: "8px 12px", border: "1px solid " + C.navy, borderRadius: 8, background: C.white, color: C.navy, fontWeight: 600, cursor: loading ? "default" : "pointer" }}>
          {loading ? "Loading bookings…" : loadError ? "Retry bookings" : "Refresh bookings"}
        </button>
      </div>
      <div className="ps-booking-date-filter" role="group" aria-labelledby="booking-date-filter-title">
        <div className="ps-booking-date-filter-heading">
          <strong id="booking-date-filter-title">Filter by date</strong>
          <button type="button" disabled={!hasDateFilter} onClick={() => { setFromDate(""); setToDate(""); }}>Clear</button>
        </div>
        <div className="ps-booking-date-filter-fields">
          <label htmlFor="booking-from-date">
            From
            <input id="booking-from-date" type="date" value={fromDate} max={toDate || undefined}
              onChange={event => setFromDate(event.target.value)} aria-invalid={invalidDateRange}
              aria-describedby={invalidDateRange ? "booking-date-filter-help booking-date-filter-error" : "booking-date-filter-help"} />
          </label>
          <label htmlFor="booking-to-date">
            To
            <input id="booking-to-date" type="date" value={toDate} min={fromDate || undefined}
              onChange={event => setToDate(event.target.value)} aria-invalid={invalidDateRange}
              aria-describedby={invalidDateRange ? "booking-date-filter-help booking-date-filter-error" : "booking-date-filter-help"} />
          </label>
        </div>
        <small id="booking-date-filter-help">Filter by the displayed booking start date. Includes both dates.</small>
        {invalidDateRange && <p id="booking-date-filter-error" className="ps-booking-date-filter-error" role="alert">Choose an end date on or after the start date.</p>}
      </div>
      {!loading && !loadError && hasDateFilter && !invalidDateRange && (
        <p className="ps-booking-filter-results" role="status">Showing {bookings.length} of {dbBookings.length} bookings</p>
      )}
      {cancelNotice && <div role="status" style={{ background: C.mossLight, color: C.moss, border: "1px solid "+C.moss, borderRadius: 9, padding: "9px 12px", fontSize: 12, marginBottom: 12 }}>{cancelNotice}</div>}
      {loading && <p role="status" style={{ color: C.muted, fontSize: 13 }}>Loading your bookings…</p>}
      {loadError && <p role="alert" style={{ color: C.red, fontSize: 13 }}>{loadError}</p>}
      {!loading && !loadError && dbBookings.length === 0 && (
        <div style={{ color: C.muted, fontSize: 13 }}>
          <p>You don't have any bookings yet. Browse available driveways to get started.</p>
          <FindParkingLink />
        </div>
      )}
      {!loading && !loadError && dbBookings.length > 0 && hasDateFilter && !invalidDateRange && bookings.length === 0 && (
        <p className="ps-booking-filter-empty">No bookings found for these dates. Adjust the dates or select Clear to see all bookings.</p>
      )}
      {bookings.map(b => {
        const isHighlighted = highlightBookingId != null && String(b.rawId) === String(highlightBookingId);
        const displayStatus = getBookingDisplayStatus(b.status, b.bookingStart, b.bookingEnd, currentTime);
        const hasEnded = displayStatus === "Completed";
        const isPast = displayStatus === "Completed" || displayStatus === "Cancelled";
        const isExpanded = !isPast || (expandedPastBookings[b.id] ?? isHighlighted);
        const isRideshareEligible = !hasEnded && (displayStatus === "Upcoming" || displayStatus === "Active");
        const isActive = displayStatus === "Active" && !hasEnded;
        const canReview = displayStatus === "Completed";
        const detailsId = `booking-details-${b.rawId}`;
        const bookingFollowup = (
              <div className={`ps-driver-booking-followup${displayStatus === "Completed" ? " is-completed" : ""}`}>
              <BookingVehicleVisual vehicle={b.vehicle} />
              <div className="ps-driver-booking-footer">
                <div className="ps-driver-booking-controls">
              <div className="ps-driver-booking-actions" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {isRideshareEligible && (
                  <div className="ps-booking-navigation-group">
                    <Btn small variant="amber" onClick={() => onNavigateToParking(b.listing)}>🧭 Navigate to parking</Btn>
                    <button type="button" className="ps-change-navigation-app" onClick={() => onChangeNavigationApp(b.listing)}>Change app</button>
                  </div>
                )}
                {isActive && <Btn small variant="primary" onClick={() => onExtend?.(b.rawId)}>⏱ Add time</Btn>}
                <Btn small variant="outline" onClick={() => onMessage(b.listing)}>💬 Message host</Btn>
                {b.canCancel && !hasEnded && !cancellationDeadlineError(b.cancellationDeadline, currentTime) && <Btn small variant="outline" onClick={() => { openCancellation(b); }}>Cancel booking</Btn>}
                {canReview && !reviewed[b.id] && (
                  <Btn small variant="moss" onClick={() => setReviewTarget(b)}>⭐ Review</Btn>
                )}
                {reviewed[b.id] && <span style={{ fontSize: 11, color: C.moss, fontWeight: 600, alignSelf: "center" }}>✓ Reviewed</span>}
              </div>
                </div>
              </div>
              </div>
        );
        const parkingPreview = (
          <BookingParkingDetails listing={b.listing} spotLabel={b.spotLabel} vehicle={b.vehicle} compact={isPast}>
            {!isPast && bookingFollowup}
          </BookingParkingDetails>
        );
        return (
        <div
          className={`ps-driver-booking-card${isPast ? " is-past" : ""}${isExpanded ? " is-expanded" : " is-collapsed"}`}
          key={b.id}
          ref={isHighlighted ? highlightRef : null}
          style={{
            background: C.white,
            border: isHighlighted ? "2px solid " + C.amber : "1px solid " + C.concrete,
            boxShadow: isHighlighted ? "0 0 0 4px " + C.amberLight : "none",
            borderRadius: 12, padding: "16px 18px", marginBottom: 12, position: "relative", overflow: "hidden",
          }}
        >
          <div className="ps-driver-booking-summary" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div className="ps-driver-booking-summary-copy">
              <div style={{ fontWeight: 700, color: C.navy, fontSize: 15, marginBottom: 3 }}>{b.listing.title}</div>
              <div style={{ fontSize: 12, fontWeight: 600, color: C.navy, lineHeight: 1.5, overflowWrap: "anywhere" }}>Reservation #PK-{b.rawId}</div>
            </div>
            <div className="ps-driver-booking-status" style={{ textAlign: "right", position: "relative", zIndex: 1 }}>
              <Badge color={displayStatus === "Upcoming" || displayStatus === "Active" ? C.moss : C.navy}>{displayStatus}</Badge>
              <div style={{ fontWeight: 800, color: C.amber, fontSize: 18, marginTop: 8 }}>Booking total: {money(b.total)} CAD</div>
              {b.refundReviewRequired && <p style={{ fontSize: 11, color: C.muted }}>Refund recorded or processing. <a href="/contact">Contact support</a> with cancellation or refund questions.</p>}

            </div>
          </div>
          {isPast ? (
            <div className="ps-past-booking-overview">
              <div className="ps-past-booking-schedule" aria-label={`Reservation date ${b.date}, starts ${b.startTime}, ends ${b.endDate ? b.endDate + " " : ""}${b.endTime}, duration ${b.duration}, ${b.timeZoneLabel}`}>
                <strong>{b.date}</strong>
                <span>{b.startTime} – {b.endDate ? b.endDate + " " : ""}{b.endTime} <span className="ps-past-booking-duration">· {b.duration}</span></span>
                <span>{b.timeZoneLabel}</span>
              </div>
              <button
                type="button"
                className="ps-past-booking-toggle"
                aria-expanded={isExpanded}
                aria-controls={detailsId}
                aria-label={`${isExpanded ? "Collapse" : "Expand"} ${b.listing.title} booking`}
                onClick={() => setExpandedPastBookings(open => ({ ...open, [b.id]: !isExpanded }))}
              >
                <span>{isExpanded ? "Hide details" : "View details"}</span>
                <span aria-hidden="true">{isExpanded ? "−" : "+"}</span>
              </button>
            </div>
          ) : (
          <BookingSchedule
            date={b.date}
            endDate={b.endDate}
            startTime={b.startTime}
            endTime={b.endTime}
            timeZoneLabel={b.timeZoneLabel}
            duration={b.duration}
            bookingEnd={b.bookingEnd}
            isActive={displayStatus === "Active"}
            currentTime={currentTime}
          />
          )}
          {isExpanded && (
            <div id={detailsId} className="ps-driver-booking-details">
              <BookingPricingDetails pricing={b.pricingSummary} />
              {b.bookingIsScheduled && <p style={{fontSize:12,color:C.navy,lineHeight:1.6}}>{scheduledCancellationText(b.cancellationPolicyVersion)}</p>}
              <div className="ps-driver-booking-address">📍 {b.listing.address}</div>
              {b.event && <EventDestinationSummary event={b.event} booking />}
              {displayStatus === "Completed" ? (
                <div className="ps-completed-booking-panel">
                  {parkingPreview}
                  {bookingFollowup}
                </div>
              ) : (
                <>
                  {parkingPreview}
                  {isPast && bookingFollowup}
                </>
              )}
              {isRideshareEligible && <RidesharePickupCard listing={b.listing} />}
              {isRideshareEligible && (
                <div className="ps-driver-arrival-instructions">
                  <strong>Arrival instructions</strong>
                  <span>{b.listing.description || "Review the listing details before you arrive."}</span>
                </div>
              )}
            </div>
          )}
        </div>
        );
      })}

      {reviewTarget && (
        <ReviewModal
          key={`${user?.id}:${reviewTarget.id}`}
          booking={reviewTarget}
          onClose={() => setReviewTarget(null)}
          onSubmit={() => { setReviewed(r => ({ ...r, [reviewTarget.id]: true })); setReviewTarget(null); }}
          user={user}
        />
      )}
      {cancelTarget && (
        <CancellationModal
          key={cancellationKey}
          title={`Cancel ${cancelTarget.listing.title}?`}
          actor="driver"
          cancellationDeadline={cancelTarget.cancellationDeadline}
          cancellationPolicyVersion={cancelTarget.cancellationPolicyVersion}
          busy={cancelBusy}
          error={cancelError}
          onClose={closeCancellation}
          onConfirm={cancelDriverBooking}
        />
      )}
    </div>
  );
}

function ReviewModal({ booking, onClose, onSubmit, user }) {
  const reviewTextId = useId();
  const numericId = String(booking.listing.id).startsWith("db-") ? Number(String(booking.listing.id).slice(3)) : null;
  const { draft: { rating, text }, error, submitting, change, submit, cancel } =
    useReviewSubmission(user, numericId, booking.id, onSubmit, true);
  const close = () => { if (cancel()) onClose(); };

  return (
    <Modal title={"Review "+booking.listing.title} onClose={close}>
      <div style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 12, color: C.muted, fontWeight: 600, marginBottom: 8 }}>Your rating</div>
        <div role="group" aria-label="Your rating" style={{ display: "flex", gap: 6 }}>
          {[1,2,3,4,5].map(n => (
            <button key={n} type="button" aria-label={`${n} ${n === 1 ? "star" : "stars"} out of 5`} aria-pressed={rating === n}
              onClick={() => change({ rating: n })} disabled={submitting} style={{ background:"none", border:"none", fontSize:28, cursor:"pointer", color: n <= rating ? C.amber : C.concrete, padding:0 }}>★</button>
          ))}
        </div>
      </div>
      <div style={{ marginBottom: 18 }}>
        <label htmlFor={reviewTextId} style={{ display: "block", fontSize: 12, color: C.muted, fontWeight: 600, marginBottom: 6 }}>Your review</label>
        <textarea id={reviewTextId}
          value={text} onChange={e => change({ text: e.target.value })} disabled={submitting} maxLength={1500}
          placeholder="Share your experience with this driveway…"
          style={{ width:"100%", border:"1px solid "+C.concrete, borderRadius:8, padding:"10px 14px", fontSize:13, resize:"vertical", minHeight:90, fontFamily:"'Poppins', sans-serif", color:C.navy, outline:"none", boxSizing:"border-box" }}
        />
      </div>
      {error && <div role="alert" style={{ color: C.red, fontSize: 12, marginBottom: 12 }}>{error}</div>}
      <div style={{ display:"flex", gap:10 }}>
        <Btn variant="ghost" onClick={close}>Cancel</Btn>
        <Btn variant="moss" full onClick={submit} disabled={!text.trim() || submitting}>{submitting ? "Submitting…" : "Submit review"}</Btn>
      </div>
    </Modal>
  );
}

// ─── Driver Profile ──────────────────────────────────────────────────────────
// Booking-only vehicle editor is shared by Hosts and Drivers.
function BookingVehicleForm({ user, onSaved, onCancel }) {
  const accountId = user?.id || null;
  const [form, setForm] = useState(() => Object.fromEntries(["vehicleType", "vehicleMake", "vehicleModel", "vehicleColour", "licensePlate"].map(key => [key, user?.[key] || ""])));
  const [errors, setErrors] = useState({});
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const lifetime = useRef({accountId, active:true});
  const attempt = useRef(null);
  if (lifetime.current.accountId !== accountId) {
    lifetime.current.active = false;
    if (attempt.current) attempt.current.active = false;
    attempt.current = null;
    lifetime.current = {accountId, active:true};
  }
  const owner = lifetime.current;
  const canAct = () => owner.active && lifetime.current === owner;
  useEffect(() => {
    owner.active = true;
    return () => {
      owner.active = false;
      if (attempt.current?.owner === owner) attempt.current.active = false;
    };
  }, [accountId]);
  const update = (field, value) => {
    if (!canAct() || attempt.current?.pending) return;
    setForm(current => ({...current, [field]:value, ...(field === "vehicleMake" ? {vehicleModel:""} : {})}));
    setErrors(current => ({...current,[field]:"",...(field === "vehicleMake" ? {vehicleModel:""} : {})}));
    setSaveError("");
  };
  const save = async event => {
    event.preventDefault();
    if (!canAct() || attempt.current?.pending) return;
    const validation = validateBookingVehicle(form);
    setErrors(validation.errors); setSaveError("");
    if (!validation.valid) return;
    const work = {owner,active:true,pending:true};
    attempt.current = work;
    const isCurrent = () => canAct() && work.active && attempt.current === work;
    setSaving(true);
    try {
      const saved = await saveBookingVehicle({client:supabase,vehicle:validation.vehicle,accountId,isCurrent});
      if (isCurrent() && saved) onSaved?.(saved);
    } catch (error) {
      if (isCurrent()) {
        if (error.fieldErrors) setErrors(error.fieldErrors);
        setSaveError(error.message || "Unable to save your vehicle. Please try again.");
      }
    } finally {
      work.pending = false;
      if (isCurrent()) { attempt.current = null; setSaving(false); }
    }
  };
  return (
    <form className="ps-booking-vehicle-form" onSubmit={save} aria-label="Save a booking vehicle" aria-busy={saving}>
      <h4>Add or update your vehicle</h4>
      <p>Saved as your primary vehicle for this and future bookings.</p>
      <VehicleProfileFields vehicle={form} required disabled={saving} idPrefix="booking-vehicle" errors={errors}
        onUpdate={update} onMakeChange={value => update("vehicleMake", value)}
        helpText="Vehicle details are shared with the Host for your booking." />
      {saveError && <p className="ps-booking-vehicle-error" role="alert">{saveError}</p>}
      <div className="ps-booking-vehicle-form-actions">
        <button type="submit" disabled={saving}>{saving ? "Saving vehicle…" : "Save vehicle"}</button>
        <button type="button" disabled={saving} onClick={() => {if (canAct() && !attempt.current?.pending) onCancel?.();}}>Cancel</button>
      </div>
    </form>
  );
}

function GuestCheckoutFields({value,onChange}) {
  const [touched,setTouched]=useState({});
  const validation=validateGuestCheckout(value,{requireTerms:!LEGAL_ACCEPTANCE_QA,requireName:LEGAL_POLICY_FINAL_RELEASE});
  const errors=Object.fromEntries(Object.entries(validation.errors).filter(([field])=>touched[field]));
  const update=(field,next)=>{
    setTouched(current=>({...current,[field]:true}));
    onChange(current=>field==='name' || field==='email' || field==='acceptTerms' ? {...current,[field]:next}
      : {...current,vehicle:{...current.vehicle,[field]:next,...(field==='vehicleMake' ? {vehicleModel:''} : {})}});
  };
  return <section className="ps-guest-fields" aria-label="Guest checkout details">
    <h4>Your guest booking details</h4>
    <p>No account or password. Your email receives the receipt and secure booking link.</p>
    {LEGAL_POLICY_FINAL_RELEASE && <div className="ps-profile-field">
      <label htmlFor="guest-checkout-name">Full name <span>Required</span></label>
      <input id="guest-checkout-name" type="text" autoComplete="name" required maxLength={120}
        value={value.name || ''} onChange={event=>update('name',event.target.value)}
        aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'guest-checkout-name-error' : undefined} />
      {errors.name && <small id="guest-checkout-name-error" role="alert">{errors.name}</small>}
    </div>}
    <div className="ps-profile-field">
      <label htmlFor="guest-checkout-email">Email <span>Required</span></label>
      <input id="guest-checkout-email" type="email" autoComplete="email" inputMode="email" required maxLength={254}
        value={value.email} onChange={event=>update('email',event.target.value)}
        aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'guest-checkout-email-error' : undefined} />
      {errors.email && <small id="guest-checkout-email-error" role="alert">{errors.email}</small>}
    </div>
    <VehicleProfileFields vehicle={value.vehicle} idPrefix="guest-checkout-vehicle" required errors={errors}
      onUpdate={update} onMakeChange={next=>update('vehicleMake',next)}
      helpText="Vehicle details identify your reserved space to the Host. They are saved with this booking." />
    {!LEGAL_ACCEPTANCE_QA && <label className="ps-guest-consent">
      <input type="checkbox" checked={value.acceptTerms} onChange={event=>update('acceptTerms',event.target.checked)} />
      <span><LegalAgreementText/></span>
    </label>}
    {LEGAL_ACCEPTANCE_QA && <p>Your email receives the private booking link. Your Host receives the vehicle details needed to identify your reservation. <a href={legalAgreementPath('privacy')} target="_blank" rel="noopener noreferrer">Privacy Policy</a>. You will review and accept the booking policies before payment.</p>}
    {errors.acceptTerms && <p role="alert">{errors.acceptTerms}</p>}
  </section>;
}

function VehicleProfileFields({ vehicle, idPrefix, errorPrefix = "", errors, onUpdate, onMakeChange, helpText, disabled = false, required = false }) {
  const errorFor = field => errors[errorPrefix ? `${errorPrefix}.${field}` : field];
  const errorId = field => `${idPrefix}-${field}-error`;
  const describedBy = field => errorFor(field) ? errorId(field) : undefined;

  return (
    <div className="ps-profile-vehicle-fields">
      <div className="ps-profile-field">
        <label htmlFor={`${idPrefix}-type`}>Vehicle type <span>Optional</span></label>
        <select id={`${idPrefix}-type`} value={vehicle.vehicleType || ""} disabled={disabled}
          onChange={event => onUpdate("vehicleType", event.target.value)}
          aria-invalid={Boolean(errorFor("vehicleType"))} aria-describedby={describedBy("vehicleType")}>
          <option value="">Not specified</option>
          {Object.entries(VEHICLE_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        {errorFor("vehicleType") && <small id={errorId("vehicleType")} role="alert">{errorFor("vehicleType")}</small>}
      </div>
      <div className="ps-profile-field">
        <label htmlFor={`${idPrefix}-make`}>Vehicle make <span>{required ? "Required" : "Recommended"}</span></label>
        <select required={required}
          disabled={disabled}
          id={`${idPrefix}-make`}
          value={vehicle.vehicleMake || ""}
          onChange={event => onMakeChange(event.target.value)}
          aria-invalid={Boolean(errorFor("vehicleMake"))}
          aria-describedby={describedBy("vehicleMake")}
        >
          <option value="">Select make</option>
          {VEHICLE_MAKES.map(make => <option key={make} value={make}>{make}</option>)}
        </select>
        {errorFor("vehicleMake") && <small id={errorId("vehicleMake")} role="alert">{errorFor("vehicleMake")}</small>}
      </div>

      <div className="ps-profile-field">
        <label htmlFor={`${idPrefix}-model`}>Vehicle model <span>{required ? "Required" : "Recommended"}</span></label>
        <select required={required}
          id={`${idPrefix}-model`}
          value={vehicle.vehicleModel || ""}
          onChange={event => onUpdate("vehicleModel", event.target.value)}
          disabled={disabled || !vehicle.vehicleMake}
          aria-invalid={Boolean(errorFor("vehicleModel"))}
          aria-describedby={describedBy("vehicleModel")}
        >
          <option value="">{vehicle.vehicleMake ? "Select model" : "Select a make first"}</option>
          {(VEHICLE_MODELS[vehicle.vehicleMake] || []).map(model => <option key={model} value={model}>{model}</option>)}
        </select>
        {errorFor("vehicleModel") && <small id={errorId("vehicleModel")} role="alert">{errorFor("vehicleModel")}</small>}
      </div>

      <div className="ps-profile-field">
        <label htmlFor={`${idPrefix}-colour`}>Vehicle colour <span>{required ? "Required" : "Recommended"}</span></label>
        <select required={required}
          disabled={disabled}
          id={`${idPrefix}-colour`}
          value={vehicle.vehicleColour || ""}
          onChange={event => onUpdate("vehicleColour", event.target.value)}
          aria-invalid={Boolean(errorFor("vehicleColour"))}
          aria-describedby={describedBy("vehicleColour")}
        >
          <option value="">Select colour</option>
          {VEHICLE_COLOURS.map(colour => <option key={colour} value={colour}>{colour}</option>)}
        </select>
        {errorFor("vehicleColour") && <small id={errorId("vehicleColour")} role="alert">{errorFor("vehicleColour")}</small>}
      </div>

      <div className="ps-profile-field">
        <label htmlFor={`${idPrefix}-license-plate`}>License plate number <span>{required ? "Required" : "Recommended"}</span></label>
        <input required={required}
          disabled={disabled}
          id={`${idPrefix}-license-plate`}
          autoCapitalize="characters"
          autoComplete="off"
          maxLength={15}
          placeholder="ABCD 123"
          value={vehicle.licensePlate || ""}
          onChange={event => onUpdate("licensePlate", event.target.value.toUpperCase())}
          aria-invalid={Boolean(errorFor("licensePlate"))}
          aria-describedby={errorFor("licensePlate") ? errorId("licensePlate") : `${idPrefix}-help`}
        />
        {errorFor("licensePlate") && <small id={errorId("licensePlate")} role="alert">{errorFor("licensePlate")}</small>}
        {helpText && <em id={`${idPrefix}-help`}>{helpText}</em>}
      </div>
    </div>
  );
}

async function persistDriverProfile(profile, accountId, isCurrent) {
  const body = JSON.stringify(profile);
  const currentSession = async () => {
    const { data, error } = await supabase.auth.getSession();
    if (!isCurrent()) return null;
    const session = data?.session;
    if (error || !session?.access_token || session.user?.id !== accountId) {
      throw new Error("Your account changed or expired. Sign in again to confirm your profile.");
    }
    return session;
  };
  const session = await currentSession();
  if (!session || !isCurrent()) return null;
  const response = await fetch("/api/profile", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
    body,
  });
  if (!isCurrent()) return null;
  const payload = await response.json().catch(() => ({}));
  if (!isCurrent()) return null;
  if (!response.ok) {
    const error = new Error(payload.error || "Couldn't confirm your saved profile. Sign in again to check before retrying.");
    if (payload.errors && typeof payload.errors === "object" && !Array.isArray(payload.errors)) error.fieldErrors = payload.errors;
    throw error;
  }
  const returned = payload.profile;
  const fields = ["name", "phone", "vehicleDetails", "vehicleMake", "vehicleModel", "vehicleColour", "licensePlate"];
  if (!returned || !fields.every(field => typeof returned[field] === "string") || !Array.isArray(returned.guestVehicles)) {
    throw new Error("Couldn't confirm your saved profile. Sign in again to check before retrying.");
  }
  const validated = validateDriverProfile(returned);
  if (!validated.valid) throw new Error("Couldn't confirm your saved profile. Sign in again to check before retrying.");
  try {
    // Avoid refreshing a different account after a delayed PATCH response.
    if (!await currentSession() || !isCurrent()) return null;
    const { data, error } = await supabase.auth.refreshSession();
    if (!isCurrent()) return null;
    if (error || !data?.session?.access_token || data.session.user?.id !== accountId) throw new Error("Session changed");
    if (!await currentSession() || !isCurrent()) return null;
  } catch {
    if (!isCurrent()) return null;
    throw new Error("Your profile was saved, but we couldn't confirm your current session. Sign in again to confirm the saved details.");
  }
  return validated.normalised;
}

function DriverProfileView({ user, onProfileUpdated }) {
  const [form, setForm] = useState({
    name: user?.name || "",
    phone: user?.phone || "",
    vehicleType: user?.vehicleType || "",
    vehicleMake: user?.vehicleMake || "",
    vehicleModel: user?.vehicleModel || "",
    vehicleColour: user?.vehicleColour || "",
    licensePlate: user?.licensePlate || "",
    guestVehicles: Array.isArray(user?.guestVehicles) ? user.guestVehicles : [],
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [primaryOpen, setPrimaryOpen] = useState(true);
  const [openGuestIds, setOpenGuestIds] = useState({});
  const completion = getDriverProfileCompletion(form);
  const accountId = user?.id || null;
  const lifetime = useRef({ accountId, active: true });
  const attempt = useRef(null);
  if (lifetime.current.accountId !== accountId) {
    lifetime.current.active = false;
    if (attempt.current) attempt.current.active = false;
    attempt.current = null;
    lifetime.current = { accountId, active: true };
  }
  const owner = lifetime.current;
  const canAct = () => Boolean(accountId) && owner.active && lifetime.current === owner;
  useEffect(() => {
    owner.active = true;
    setSaving(false);
    return () => {
      owner.active = false;
      if (attempt.current?.owner === owner) { attempt.current.active = false; attempt.current = null; }
    };
  }, [accountId]);

  useEffect(() => {
    if (attempt.current?.pending) return;
    setForm({
      name: user?.name || "",
      phone: user?.phone || "",
      vehicleType: user?.vehicleType || "",
      vehicleMake: user?.vehicleMake || "",
      vehicleModel: user?.vehicleModel || "",
      vehicleColour: user?.vehicleColour || "",
      licensePlate: user?.licensePlate || "",
      guestVehicles: Array.isArray(user?.guestVehicles) ? user.guestVehicles : [],
    });
  }, [user?.id, user?.name, user?.phone, user?.vehicleType, user?.vehicleMake, user?.vehicleModel, user?.vehicleColour, user?.licensePlate, user?.guestVehicles]);

  const update = (field, value) => {
    if (!canAct() || attempt.current?.pending) return;
    setForm(current => ({ ...current, [field]: value }));
    setErrors(current => ({ ...current, [field]: "" }));
    setSaved(false);
  };

  const updateVehicleMake = value => {
    if (!canAct() || attempt.current?.pending) return;
    setForm(current => ({ ...current, vehicleMake: value, vehicleModel: "" }));
    setErrors(current => ({ ...current, vehicleMake: "", vehicleModel: "" }));
    setSaved(false);
  };

  const updateGuestVehicle = (index, field, value) => {
    if (!canAct() || attempt.current?.pending) return;
    setForm(current => ({
      ...current,
      guestVehicles: current.guestVehicles.map((vehicle, vehicleIndex) =>
        vehicleIndex === index ? { ...vehicle, [field]: value } : vehicle
      ),
    }));
    setErrors(current => ({ ...current, [`guestVehicles.${index}.${field}`]: "" }));
    setSaved(false);
  };

  const updateGuestVehicleMake = (index, value) => {
    if (!canAct() || attempt.current?.pending) return;
    setForm(current => ({
      ...current,
      guestVehicles: current.guestVehicles.map((vehicle, vehicleIndex) =>
        vehicleIndex === index ? { ...vehicle, vehicleMake: value, vehicleModel: "" } : vehicle
      ),
    }));
    setErrors(current => ({
      ...current,
      [`guestVehicles.${index}.vehicleMake`]: "",
      [`guestVehicles.${index}.vehicleModel`]: "",
    }));
    setSaved(false);
  };

  const addGuestVehicle = () => {
    if (!canAct() || attempt.current?.pending) return;
    if (form.guestVehicles.length >= MAX_GUEST_VEHICLES) return;
    const id = `guest-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setForm(current => ({
      ...current,
      guestVehicles: [...current.guestVehicles, { id, vehicleType: "", vehicleMake: "", vehicleModel: "", vehicleColour: "", licensePlate: "" }],
    }));
    setOpenGuestIds(current => ({ ...current, [id]: true }));
    setErrors(current => ({ ...current, guestVehicles: "" }));
    setSaved(false);
  };

  const removeGuestVehicle = index => {
    if (!canAct() || attempt.current?.pending) return;
    setForm(current => ({ ...current, guestVehicles: current.guestVehicles.filter((_, vehicleIndex) => vehicleIndex !== index) }));
    setErrors({});
    setSaved(false);
  };

  const save = async () => {
    if (!canAct() || attempt.current?.pending) return;
    const validation = validateDriverProfile(form);
    setErrors(validation.errors);
    setSaveError("");
    setSaved(false);
    if (!validation.valid) {
      if (["vehicleType", "vehicleMake", "vehicleModel", "vehicleColour", "licensePlate"].some(field => validation.errors[field])) {
        setPrimaryOpen(true);
      }
      const guestIndexes = Object.keys(validation.errors)
        .map(key => key.match(/^guestVehicles\.(\d+)\./)?.[1])
        .filter(index => index !== undefined)
        .map(Number);
      if (guestIndexes.length) {
        setOpenGuestIds(current => ({
          ...current,
          ...Object.fromEntries(guestIndexes.map(index => [form.guestVehicles[index]?.id, true]).filter(([id]) => id)),
        }));
      }
      return;
    }

    const work = { owner, active: true, pending: true };
    attempt.current = work;
    const isCurrent = () => canAct() && work.active && attempt.current === work;
    setSaving(true);
    try {
      const profile = await persistDriverProfile(validation.normalised, accountId, isCurrent);
      if (!isCurrent() || !profile) return;
      const profileComplete = getDriverProfileCompletion(profile).complete;
      setForm(profile);
      onProfileUpdated({ id: accountId, ...profile, profileComplete });
      setSaved(true);
    } catch (error) {
      if (isCurrent()) {
        if (error?.fieldErrors) setErrors(error.fieldErrors);
        setSaveError(error?.message || "Couldn't confirm your saved profile. Sign in again to check before retrying.");
      }
    } finally {
      work.pending = false;
      if (isCurrent()) { attempt.current = null; setSaving(false); }
    }
  };

  return (
    <div className="ps-driver-profile-page">
      <section className="ps-driver-profile-intro">
        <div>
          <div className="ps-profile-eyebrow">DRIVER PROFILE</div>
          <h1>Your MyParkShare profile</h1>
          <p>Keep your contact and vehicle details ready so future bookings are easier to manage.</p>
        </div>
        <div className={`ps-profile-completion-card${completion.complete ? " is-complete" : ""}`} aria-label={`Profile ${completion.percentage}% complete`}>
          <strong>{completion.complete ? "Profile complete" : `${completion.completed} of ${completion.total} complete`}</strong>
          <span>{completion.percentage}%</span>
          <div><i style={{ width: `${completion.percentage}%` }} /></div>
        </div>
      </section>

      <section className="ps-driver-profile-card">
        <div className="ps-driver-profile-fields">
          <div className="ps-profile-field">
            <label htmlFor="driver-profile-name">Full name <span>Required</span></label>
            <input
              id="driver-profile-name"
              name="name"
              autoComplete="name"
              disabled={saving}
              value={form.name}
              onChange={event => update("name", event.target.value)}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? "driver-profile-name-error" : undefined}
            />
            {errors.name && <small id="driver-profile-name-error" role="alert">{errors.name}</small>}
          </div>

          <div className="ps-profile-field">
            <label htmlFor="driver-profile-email">Email</label>
            <input id="driver-profile-email" type="email" value={user?.email || ""} readOnly aria-readonly="true" />
            <em>Your sign-in email cannot be changed here.</em>
          </div>

          <div className="ps-profile-field">
            <label htmlFor="driver-profile-phone">Phone number <span>Recommended</span></label>
            <input
              id="driver-profile-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="416-555-0100"
              disabled={saving}
              value={form.phone}
              onChange={event => update("phone", event.target.value)}
              aria-invalid={Boolean(errors.phone)}
              aria-describedby={errors.phone ? "driver-profile-phone-error" : undefined}
            />
            {errors.phone && <small id="driver-profile-phone-error" role="alert">{errors.phone}</small>}
          </div>

          <div className="ps-vehicle-accordion">
            <button type="button" className="ps-vehicle-accordion-toggle" onClick={() => setPrimaryOpen(open => !open)} aria-expanded={primaryOpen} aria-controls="primary-vehicle-fields">
              <span className="ps-vehicle-toggle-main">
                <VehicleBadge vehicle={form} />
                <span className="ps-vehicle-toggle-copy">
                  <span className="ps-vehicle-title-row"><strong>Primary vehicle</strong><em>Primary</em></span>
                  <small>{formatVehicleVisualSummary(form) || "Add your main vehicle"}</small>
                  {form.licensePlate && <b>{form.licensePlate}</b>}
                </span>
              </span>
              <i aria-hidden="true">{primaryOpen ? "−" : "+"}</i>
            </button>
            {primaryOpen && (
              <div id="primary-vehicle-fields" className="ps-vehicle-accordion-body">
                <VehicleProfileFields
                  disabled={saving}
                  vehicle={form}
                  idPrefix="driver-profile-primary"
                  errors={errors}
                  onUpdate={update}
                  onMakeChange={updateVehicleMake}
                  helpText="This is the vehicle MyParkShare will select by default when you book."
                />
              </div>
            )}
          </div>

          <div className="ps-guest-vehicle-list">
            {form.guestVehicles.map((vehicle, index) => {
              const isOpen = Boolean(openGuestIds[vehicle.id]);
              return (
                <div className="ps-vehicle-accordion ps-guest-vehicle" key={vehicle.id}>
                  <button type="button" className="ps-guest-vehicle-toggle" onClick={() => setOpenGuestIds(current => ({ ...current, [vehicle.id]: !current[vehicle.id] }))} aria-expanded={isOpen} aria-controls={`guest-vehicle-${vehicle.id}`}>
                    <span className="ps-vehicle-toggle-main">
                      <VehicleBadge vehicle={vehicle} />
                      <span className="ps-vehicle-toggle-copy">
                        <strong>Guest vehicle {index + 1}</strong>
                        <small>{formatVehicleVisualSummary(vehicle) || "Add vehicle details"}</small>
                        {vehicle.licensePlate && <b>{vehicle.licensePlate}</b>}
                      </span>
                    </span>
                    <i aria-hidden="true">{isOpen ? "−" : "+"}</i>
                  </button>
                  {isOpen && (
                    <div id={`guest-vehicle-${vehicle.id}`} className="ps-guest-vehicle-body">
                      <VehicleProfileFields disabled={saving} vehicle={vehicle} idPrefix={`driver-profile-guest-${index}`} errorPrefix={`guestVehicles.${index}`} errors={errors} onUpdate={(field, value) => updateGuestVehicle(index, field, value)} onMakeChange={value => updateGuestVehicleMake(index, value)} helpText="Only the Host for a booking using this vehicle will see these details." />
                      <button type="button" className="ps-remove-guest-vehicle" onClick={() => removeGuestVehicle(index)} disabled={saving}>Remove guest vehicle</button>
                    </div>
                  )}
                </div>
              );
            })}
            {errors.guestVehicles && <small className="ps-guest-vehicle-error" role="alert">{errors.guestVehicles}</small>}
            <button type="button" className="ps-add-guest-vehicle" onClick={addGuestVehicle} disabled={saving || form.guestVehicles.length >= MAX_GUEST_VEHICLES}>
              + Add guest vehicle{form.guestVehicles.length >= MAX_GUEST_VEHICLES ? ` (maximum ${MAX_GUEST_VEHICLES})` : ""}
            </button>
          </div>
        </div>

        <aside className="ps-profile-checklist" aria-label="Profile checklist">
          <h2>Profile checklist</h2>
          {completion.items.map(item => (
            <div key={item.id} className={item.complete ? "is-complete" : ""}>
              <span aria-hidden="true">{item.complete ? "✓" : "○"}</span>
              {item.label}
            </div>
          ))}
          <p>You can save now and return later. Recommended details improve readiness but do not block browsing.</p>
        </aside>

        {saveError && <div className="ps-profile-message is-error" role="alert">{saveError}</div>}
        {saved && <div className="ps-profile-message is-success" role="status">✓ Profile saved successfully.</div>}
        <div className="ps-profile-actions">
          <button type="button" onClick={save} disabled={saving}>{saving ? "Saving…" : "Save profile"}</button>
        </div>
      </section>
    </div>
  );
}

// ─── Sign In Modal ────────────────────────────────────────────────────────────
function SignInModal({ onClose, onAuth, initialScreen = "landing", closeOnAuth = true, signupRole = null, recoveryAccountId = null, onRecoveryComplete = () => {} }) {
  const [screen, setScreen] = useState(initialScreen); // landing | signin | signup | role | disclaimer | recovery | recoverySuccess
  const [form, setForm] = useState(emptyAuthForm);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [pendingUser, setPendingUser] = useState(null);
  const [agreed, setAgreed] = useState(false);
  const [authSuccess, setAuthSuccess] = useState("");
  const [resendLoading, setResendLoading] = useState(false);
  const [resendMessage, setResendMessage] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const [recoveryInvalid, setRecoveryInvalid] = useState(initialScreen === "recovery" && !recoveryAccountId);
  const recoveryOwner = useRef({ accountId:recoveryAccountId, valid:Boolean(recoveryAccountId) });
  const emailBusy = resendLoading || resetLoading;
  const emailAttempt = useRef(null);
  const emailRevision = useRef(0);
  const lastAuthEmailAt = useRef({ resend: null, reset: null });
  const invalidateEmailAttempt = () => {
    if (emailAttempt.current) emailAttempt.current.active = false;
    emailAttempt.current = null;
  };

  const credentialAttempt = useRef(null);
  const authModalActive = useRef(true);
  const authContext = useRef({ screen, active: true });
  if (authContext.current.screen !== screen) {
    authContext.current.active = false;
    if (credentialAttempt.current) { credentialAttempt.current.active = false; credentialAttempt.current = null; setLoading(false); }
    invalidateEmailAttempt(); emailRevision.current++;
    setResendLoading(false); setResetLoading(false);
    authContext.current = { screen, active: true };
  }
  const owner = authContext.current;
  const emailVersion = emailRevision.current;
  const canAct = () => authModalActive.current && owner.active && authContext.current === owner;
  const invalidateCredentialAttempt = () => {
    if (credentialAttempt.current) credentialAttempt.current.active = false;
    credentialAttempt.current = null;
  };
  const invalidateRecovery = () => {
    recoveryOwner.current.valid = false;
    invalidateCredentialAttempt();
    setLoading(false); setForm(emptyAuthForm()); setConfirmPassword(""); setErrors({});
    setRecoveryInvalid(true); setAuthError(RECOVERY_SESSION_CHANGED); setScreen("recovery");
  };
  useEffect(() => {
    if (initialScreen !== "recovery") return;
    if (!recoveryAccountId || recoveryOwner.current.accountId !== recoveryAccountId) {
      invalidateRecovery(); return;
    }
    // No Auth reads inside the callback. Retire queued writes immediately,
    // even before React renders the account change, and never revive A→B→A.
    const {data} = supabase.auth.onAuthStateChange((event, session) => {
      if (!authModalActive.current || !recoveryOwner.current.valid) return;
      if (event === "SIGNED_OUT" || session?.user?.id !== recoveryAccountId) invalidateRecovery();
    });
    return () => data?.subscription?.unsubscribe();
  }, [initialScreen, recoveryAccountId]);
  useEffect(() => {
    authModalActive.current = true;
    authContext.current.active = true;
    setLoading(false); setResendLoading(false); setResetLoading(false);
    return () => {
      authModalActive.current = false;
      authContext.current.active = false;
      invalidateCredentialAttempt(); invalidateEmailAttempt();
    };
  }, []);
  const closeDialog = () => {
    if (!canAct()) return;
    authModalActive.current = false;
    owner.active = false;
    invalidateCredentialAttempt(); invalidateEmailAttempt(); emailRevision.current++;
    setResendLoading(false); setResetLoading(false); setResendMessage(""); setAuthSuccess("");
    setLoading(false); setForm(emptyAuthForm()); setConfirmPassword(""); setPendingUser(null);
    setAgreed(false); setErrors({}); setAuthError("");
    onClose();
  };
  const upd = (k, v) => {
    if (!canAct() || screen === "recovery" && !recoveryOwner.current.valid || ["signin", "recovery"].includes(screen) && credentialAttempt.current?.pending || emailAttempt.current?.pending) return;
    if (k === "email" && v !== form.email) {
      emailRevision.current++;
      invalidateEmailAttempt(); setResendMessage(""); setAuthSuccess(""); setAuthError("");
    }
    setForm(f => ({ ...f, [k]: v }));
  };
  const iS = (err) => ({ width: "100%", border: "1.5px solid " + (err ? C.red : C.concrete), borderRadius: 10, padding: "11px 14px", fontSize: 14, color: C.navy, outline: "none", boxSizing: "border-box", fontFamily: "'Poppins', sans-serif", background: err ? C.redLight : C.white });
  const lS = { fontSize: 12, color: C.muted, fontWeight: 600, display: "block", marginBottom: 5 };

  const validate = () => {
    const nextErrors = validateAuthForm(form, screen);
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const [authError, setAuthError] = useState("");

  // Auth screens never inherit credentials, validation or errors from each other.
  // Keep role/disclaimer navigation separate so an in-progress signup survives.
  const openAuthScreen = target => {
    if (!canAct()) return;
    owner.active = false;
    invalidateCredentialAttempt(); invalidateEmailAttempt(); emailRevision.current++;
    const nextOwner = { screen: target, active: true };
    authContext.current = nextOwner;
    setLoading(false); setResendLoading(false); setResetLoading(false);
    setForm(emptyAuthForm());
    setConfirmPassword("");
    setErrors({});
    setAuthError("");
    setAuthSuccess("");
    setResendMessage("");
    setPendingUser(null);
    setAgreed(false);
    setScreen(target);
    return nextOwner;
  };

  const requestAuthEmail = async (kind, rawEmail, requestOwner = owner, revision = emailVersion) => {
    const ownsView = () => authModalActive.current && requestOwner.active && authContext.current === requestOwner && emailRevision.current === revision;
    if (!ownsView() || !["signin", "verify"].includes(requestOwner.screen) || credentialAttempt.current?.pending || emailAttempt.current?.pending) return;
    const message = value => kind === "resend" ? setResendMessage(value) : setAuthError(value);
    const email = String(rawEmail || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      if (kind === "resend") message("Enter the email address you used to register.");
      else { setErrors({ email: "Enter a valid email first" }); setAuthSuccess(""); }
      return;
    }
    const previous = lastAuthEmailAt.current[kind];
    if (typeof previous === "number" && Date.now() - previous < 60_000) {
      message("Please wait a minute before requesting another email.");
      return;
    }
    const attempt = { active: true, pending: true };
    emailAttempt.current = attempt;
    const current = () => ownsView() && attempt.active && emailAttempt.current === attempt;
    setResendLoading(kind === "resend"); setResetLoading(kind === "reset");
    setResendMessage("");
    if (kind === "reset") setAuthError("");
    setAuthSuccess(""); setErrors({});
    try {
      const result = kind === "resend"
        ? await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: window.location.origin } })
        : await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
      if (result?.error) throw result.error;
      if (result?.error !== null || !result.data || typeof result.data !== "object" || Array.isArray(result.data)) {
        throw new Error("We couldn't confirm the email request. Please check your inbox before trying again.");
      }
      // Keep confirmed request spacing even if its view was retired while
      // waiting. This ref is local to this modal, not server idempotency.
      lastAuthEmailAt.current[kind] = Date.now();
      if (!current()) return;
      if (kind === "resend") setResendMessage("If this account still needs verification, a fresh confirmation link has been sent. Check your inbox and spam folder.");
      else setAuthSuccess("If this account can use password recovery, check your inbox for a reset link.");
    } catch (error) {
      if (current()) message(error?.message || "Unable to request the email. Please check your inbox before trying again.");
    } finally {
      attempt.pending = false;
      if (current()) { setResendLoading(false); setResetLoading(false); emailAttempt.current = null; }
    }
  };
  const resendConfirmation = () => requestAuthEmail("resend", screen === "verify" ? pendingUser?.email : form.email);

  const submit = async () => {
    if (!canAct() || credentialAttempt.current?.pending || emailAttempt.current?.pending) return;
    if (!validate()) return;
    setAuthError("");
    setAuthSuccess("");

    if (screen === "signin") {
      const attempt = { active: true, pending: true };
      credentialAttempt.current = attempt;
      const current = () => canAct() && attempt.active && credentialAttempt.current === attempt;
      const credentials = { email: form.email, password: form.password };
      setLoading(true);
      try {
        const { data, error } = await supabase.auth.signInWithPassword(credentials);
        if (!current()) return;
        if (error) throw error;
        const accountId = data?.user?.id;
        if (!accountId || !data?.session?.access_token || data.session.user?.id !== accountId) throw new Error("Couldn't confirm your sign-in. Please try again.");
        const checkSession = async () => {
          const { data: latest, error: sessionError } = await supabase.auth.getSession();
          if (!current()) return false;
          if (sessionError || !latest?.session?.access_token || latest.session.user?.id !== accountId) throw new Error("Your session changed. Please sign in again.");
          return true;
        };
        if (!await checkSession()) return;
        const { data: profile, error: profileErr } = await supabase
          .from("profiles")
          .select("id, name, role")
          .eq("id", accountId)
          .single();
        if (!current()) return;
        if (profileErr || !profile || profile.id !== accountId || !["driver", "host"].includes(profile.role)) throw new Error("Signed in, but couldn't load your profile. Please sign in again.");
        if (!await checkSession() || !current()) return;
        attempt.active = false;
        credentialAttempt.current = null;
        setLoading(false);
        onAuth(buildAppUser(profile, data.user));
        if (closeOnAuth) closeDialog();
      } catch (error) {
        if (current()) setAuthError(error?.message || "Unable to sign in right now. Please try again.");
      } finally {
        attempt.pending = false;
        if (current()) { setLoading(false); credentialAttempt.current = null; }
      }
      return;
    }

    // Collect role and consent before the Auth write; retire the old signup
    // form immediately while keeping only the draft needed by the next step.
    const draft = { name: form.name.trim(), email: form.email.trim(), password: form.password, role: null };
    openAuthScreen("role");
    setPendingUser(draft);
  };

  const pickRole = role => {
    if (!canAct() || screen !== "role" || !pendingUser || !["driver", "host"].includes(role) || credentialAttempt.current?.pending) return;
    const draft = { ...pendingUser, role };
    openAuthScreen("disclaimer");
    setPendingUser(draft);
  };
  const backFromAuth = () => {
    if (!canAct()) return;
    if (screen === "disclaimer") {
      if (credentialAttempt.current?.pending) return;
      const draft = pendingUser;
      openAuthScreen("role");
      setPendingUser(draft);
    } else openAuthScreen("landing");
  };

  const finalizeSignup = async () => {
    if (!canAct() || screen !== "disclaimer" || credentialAttempt.current?.pending || emailAttempt.current?.pending || !agreed || !pendingUser || !["driver", "host"].includes(pendingUser.role)) return;
    const registration = { ...pendingUser };
    const registrationErrors = validateAuthForm(registration, "signup");
    if (Object.keys(registrationErrors).length) { setAuthError(Object.values(registrationErrors).join(". ")); return; }
    const attempt = { active: true, pending: true };
    credentialAttempt.current = attempt;
    const current = () => canAct() && attempt.active && credentialAttempt.current === attempt;
    let signupAccepted = false;
    let signupReplied = false;
    setAuthError(""); setLoading(true);
    try {
      const result = await supabase.auth.signUp({
        email: registration.email,
        password: registration.password,
        options: { data: { name: registration.name, role: registration.role, legal_agreed_at: new Date().toISOString(), ...(LEGAL_ACCEPTANCE_QA ? {legal_version:LEGAL_DRAFT_VERSION} : {}) } },
      });
      signupReplied = true;
      if (!current()) return;
      const outcome = signupOutcome(result?.data, result?.error);
      if (outcome.kind === "error") throw new Error(outcome.message);
      if (outcome.kind === "pending") {
        // Obfuscated duplicate registrations and unconfirmed signups share
        // generic guidance; neither proves a new account or email was created.
        openAuthScreen("verify");
        setPendingUser({ ...registration, password: "" });
        return;
      }
      signupAccepted = true;
      const data = result.data;
      const accountId = data?.user?.id;
      if (typeof accountId !== "string" || !accountId || !data?.session?.access_token || data.session.user?.id !== accountId) throw new Error("Unconfirmed signup session");
      const checkSession = async () => {
        const { data: latest, error } = await supabase.auth.getSession();
        if (!current()) return false;
        if (error || !latest?.session?.access_token || latest.session.user?.id !== accountId) throw new Error("Signup session changed");
        return true;
      };
      if (!await checkSession()) return;
      // Read the owning, server-created profile. Browser code has no profile
      // INSERT/UPDATE grant, and signup metadata does not authorize this role.
      const { data: profile, error } = await supabase
        .from("profiles")
        .select("id, name, role")
        .eq("id", accountId)
        .single();
      if (!current()) return;
      if (error || !profile || profile.id !== accountId || !["driver", "host"].includes(profile.role)) throw new Error("Signup profile unavailable");
      if (!await checkSession() || !current()) return;
      if (LEGAL_ACCEPTANCE_QA) {
        await recordLegalAcceptance(supabase, accountId, true);
        if (!current() || !await checkSession()) return;
      }
      const appUser = buildAppUser(profile, data.user);
      openAuthScreen("landing");
      if (closeOnAuth) { authModalActive.current = false; authContext.current.active = false; }
      onAuth(appUser);
      if (closeOnAuth) onClose();
    } catch (error) {
      if (!current()) return;
      if (signupAccepted) {
        // Don't ask for another account creation after Auth accepted it.
        // Clear the draft secret and recover through normal sign-in instead.
        openAuthScreen("signin");
        setForm({ ...emptyAuthForm(), email: registration.email });
        setAuthError("Sign-up was accepted, but we couldn't finish loading your account. Please sign in to continue.");
      } else {
        setAuthError(signupReplied ? error?.message || "Unable to confirm sign-up. Please sign in or try again." : "Unable to reach sign-up. Please check your email before trying again.");
      }
    } finally {
      attempt.pending = false;
      if (current()) { setLoading(false); credentialAttempt.current = null; }
    }
  };

  const resetPassword = emailOverride => requestAuthEmail("reset", typeof emailOverride === "string" ? emailOverride : form.email);
  const openVerificationSignIn = () => {
    if (!canAct() || screen !== "verify") return null;
    const email = pendingUser?.email || "";
    const nextOwner = openAuthScreen("signin");
    if (!nextOwner) return null;
    setForm({ ...emptyAuthForm(), email });
    return { email, owner: nextOwner, revision: emailRevision.current };
  };
  const resetFromVerification = () => {
    if (!canAct() || emailAttempt.current?.pending || credentialAttempt.current?.pending) return;
    const target = openVerificationSignIn();
    if (target) return requestAuthEmail("reset", target.email, target.owner, target.revision);
  };

  const updatePassword = async () => {
    if (!canAct() || screen !== "recovery" || !recoveryOwner.current.valid || recoveryOwner.current.accountId !== recoveryAccountId || credentialAttempt.current?.pending) return;
    const recoveryErrors = {};
    const passwordError = validateNewPassword(form.password);
    if (passwordError) recoveryErrors.password = passwordError;
    if (!confirmPassword) recoveryErrors.confirmPassword = "Confirm your new password";
    else if (form.password !== confirmPassword) recoveryErrors.confirmPassword = "Passwords do not match";
    setErrors(recoveryErrors);
    if (Object.keys(recoveryErrors).length) return;

    const attempt = { active: true, pending: true };
    credentialAttempt.current = attempt;
    const current = () => canAct() && recoveryOwner.current.valid && attempt.active && credentialAttempt.current === attempt;
    const password = form.password;
    setAuthError("");
    setLoading(true);
    try {
      const result = await updateRecoveryPasswordForAccount({ password, expectedAccountId:recoveryAccountId, isCurrent:current });
      if (!current()) return;
      if (result?.error) throw result.error;
      if (result?.data?.user?.id !== recoveryAccountId) throw new Error("We couldn't confirm your password update. Try signing in with your new password before requesting another reset.");
      // Clear both password fields and retire queued recovery submits before
      // React commits the success screen. A sent SDK call cannot be cancelled.
      openAuthScreen("recoverySuccess");
      onRecoveryComplete();
    } catch (error) {
      if (current()) {
        if (error?.code === "recovery_session_changed") invalidateRecovery();
        else setAuthError(error?.message || "Unable to update your password right now. Please try again.");
      }
    } finally {
      attempt.pending = false;
      if (current()) { setLoading(false); credentialAttempt.current = null; }
    }
  };

  return (
    <NativeDialog onClose={closeDialog} title={{ landing: "Sign in or create a MyParkShare account", signin: "Sign in to MyParkShare", signup: "Create a MyParkShare account", role: "Choose your MyParkShare role", disclaimer: "MyParkShare terms and privacy", verify: "Confirm your MyParkShare email", recovery: "Reset your MyParkShare password", recoverySuccess: "MyParkShare password updated" }[screen] || "MyParkShare account"}
      className="ps-auth-dialog" style={{ position: "fixed", inset: 0, margin: "auto", width: "calc(100% - 40px)", maxWidth: 400, maxHeight: "calc(100dvh - 40px)", overflowY: "auto", border: 0, padding: 0, background: C.white, borderRadius: 20, boxShadow: "0 24px 64px rgba(0,0,0,0.2)", fontFamily: "'Poppins', sans-serif" }}>
      <div style={{ background: C.white, borderRadius: 20, width: "100%", maxWidth: 400, overflow: "hidden" }}>

        {/* Modal header */}
        <div style={{ background: "linear-gradient(135deg, "+C.navy+", #33465A)", padding: "24px 24px 18px", textAlign: "center", position: "relative" }}>
          <div style={{ fontFamily: "'Poppins', sans-serif", fontSize: 26, fontWeight: 700, color: C.white, marginBottom: 4 }}>
            <img src="/brand/myparkshare-logo-hd.webp" width="1919" height="820" alt="MyParkShare" style={{ display: "block", width: "100%", maxWidth: 240, height: "auto", margin: "0 auto 8px" }} />
          </div>
          <div style={{ fontSize: 13, color: "rgba(255,255,255,0.65)" }}>
            {screen === "landing" && "Welcome — sign in or create an account"}
            {screen === "signin" && "Welcome back!"}
            {screen === "signup" && (signupRole === "host" ? "Create your free Host account" : "Create your free account")}
            {screen === "role" && "How will you use MyParkShare?"}
            {screen === "disclaimer" && "Before you continue"}
            {screen === "verify" && "Check email or sign in"}
            {screen === "recovery" && "Choose a new password"}
            {screen === "recoverySuccess" && "Password updated"}
          </div>
          {screen !== "landing" && screen !== "role" && screen !== "recovery" && screen !== "recoverySuccess" && (
            <button type="button" onClick={backFromAuth} disabled={screen === "disclaimer" && loading} style={{ position: "absolute", top: 14, left: 14, background: "rgba(255,255,255,0.15)", border: "none", borderRadius: "50%", width: 28, height: 28, cursor: "pointer", color: C.white, fontSize: 15 }}>←</button>
          )}
          <button type="button" aria-label="Close sign-in dialog" onClick={closeDialog} style={{ position: "absolute", top: 14, right: 14, background: "rgba(255,255,255,0.15)", border: "none", borderRadius: "50%", width: 28, height: 28, cursor: "pointer", color: C.white, fontSize: 17 }}>×</button>
        </div>

        <div style={{ padding: "22px 24px 26px" }}>

          {/* Landing */}
          {screen === "landing" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "flex", justifyContent: "center", marginBottom: 2 }}>
                <ResponsiveMascot
                  family="william-parker-v2"
                  name="ParkShare_William_Parker_10_Parking_Guidance_Pin"
                  alt="William and Parker welcoming you beside the MyParkShare parking pin"
                  className="ps-auth-welcome-mascot"
                  sizes="(min-width: 700px) 128px, 120px"
                />
              </div>
              <button onClick={() => openAuthScreen("signup")} style={{ background: C.amber, color: C.navy, border: "none", borderRadius: 12, padding: 14, fontSize: 15, fontWeight: 700, cursor: "pointer" }}>Create free account</button>
              <button onClick={() => openAuthScreen("signin")} style={{ background: "transparent", color: C.navy, border: "2px solid "+C.concrete, borderRadius: 12, padding: 13, fontSize: 15, fontWeight: 600, cursor: "pointer" }}>Sign in</button>
              <div style={{ textAlign: "center", fontSize: 12, color: C.muted, marginTop: 4 }}>Join the MyParkShare community.</div>
            </div>
          )}

          {/* Sign in */}
          {screen === "signin" && (
            <form onSubmit={event => { event.preventDefault(); void submit(); }} noValidate style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <label htmlFor="ps-signin-email" style={lS}>Email</label>
                <input id="ps-signin-email" disabled={loading || emailBusy} name="email" autoComplete="username" type="email" required
                  style={iS(errors.email)} placeholder="you@example.com" value={form.email}
                  onChange={event => upd("email", event.target.value)}
                  aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "ps-signin-email-error" : undefined} />
                {errors.email && <div id="ps-signin-email-error" role="alert" style={{ color: C.red, fontSize: 11, marginTop: 3 }}>{errors.email}</div>}
              </div>
              <div>
                <label htmlFor="ps-signin-password" style={lS}>Password</label>
                <input id="ps-signin-password" disabled={loading || emailBusy} name="password" autoComplete="current-password" type="password" required
                  style={iS(errors.password)} placeholder="Your password" value={form.password}
                  onChange={event => upd("password", event.target.value)}
                  aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? "ps-signin-password-error" : undefined} />
                {errors.password && <div id="ps-signin-password-error" role="alert" style={{ color: C.red, fontSize: 11, marginTop: 3 }}>{errors.password}</div>}
              </div>
              {authError && <div role="alert" style={{ color: C.red, fontSize: 12, textAlign: "center" }}>{authError}</div>}
              {isUnconfirmedEmailError(authError) && (
                <button type="button" onClick={resendConfirmation} disabled={loading || emailBusy}
                  style={{ background: "none", border: "none", color: C.moss, fontWeight: 700, fontSize: 12, cursor: resendLoading ? "default" : "pointer" }}>
                  {resendLoading ? "Sending…" : "Resend confirmation email"}
                </button>
              )}
              {resendMessage && <div role="status" style={{ color: C.moss, fontSize: 12, textAlign: "center" }}>{resendMessage}</div>}
              {authSuccess && <div role="status" style={{ color: C.moss, fontSize: 12, textAlign: "center" }}>{authSuccess}</div>}
              <button type="submit" disabled={loading || emailBusy} style={{ background: loading ? C.concrete : C.navy, color: loading ? C.muted : C.white, border: "none", borderRadius: 12, padding: 13, fontSize: 14, fontWeight: 700, cursor: loading ? "default" : "pointer", marginTop: 4 }}>{loading ? "Signing in…" : "Sign in"}</button>
              <button type="button" onClick={resetPassword} disabled={loading || emailBusy} style={{ background: "none", border: "none", color: C.moss, fontWeight: 700, cursor: "pointer", fontSize: 12 }}>{resetLoading ? "Requesting reset…" : "Forgot password?"}</button>
              <div style={{ textAlign: "center", fontSize: 12, color: C.muted }}>No account? <button type="button" onClick={() => openAuthScreen("signup")} style={{ background: "none", border: "none", color: C.navy, fontWeight: 700, cursor: "pointer", fontSize: 12 }}>Sign up free</button></div>
            </form>
          )}

          {/* Password recovery */}
          {screen === "recovery" && (
            <form onSubmit={event => { event.preventDefault(); void updatePassword(); }} noValidate style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.5, textAlign: "center" }}>Enter and confirm the new password you want to use for your MyParkShare account.</div>
              <div>
                <label htmlFor="ps-recovery-password" style={lS}>New password</label>
                <input id="ps-recovery-password" name="password" style={iS(errors.password)} type="password" autoComplete="new-password" minLength={MIN_NEW_PASSWORD_LENGTH} required disabled={loading || recoveryInvalid} placeholder={`At least ${MIN_NEW_PASSWORD_LENGTH} characters`} value={form.password} onChange={e => upd("password", e.target.value)} aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? "ps-recovery-password-error" : undefined} />
                {errors.password && <div id="ps-recovery-password-error" role="alert" style={{ color: C.red, fontSize: 11, marginTop: 3 }}>{errors.password}</div>}
              </div>
              <div>
                <label htmlFor="ps-recovery-confirm-password" style={lS}>Confirm new password</label>
                <input id="ps-recovery-confirm-password" name="confirmPassword" style={iS(errors.confirmPassword)} type="password" autoComplete="new-password" required disabled={loading || recoveryInvalid} placeholder="Re-enter your new password" value={confirmPassword} onChange={e => { if (canAct() && recoveryOwner.current.valid && !credentialAttempt.current?.pending) setConfirmPassword(e.target.value); }} aria-invalid={Boolean(errors.confirmPassword)} aria-describedby={errors.confirmPassword ? "ps-recovery-confirm-password-error" : undefined} />
                {errors.confirmPassword && <div id="ps-recovery-confirm-password-error" role="alert" style={{ color: C.red, fontSize: 11, marginTop: 3 }}>{errors.confirmPassword}</div>}
              </div>
              {authError && <div role="alert" style={{ color: C.red, fontSize: 12, textAlign: "center" }}>{authError}</div>}
              <button type="submit" disabled={loading || recoveryInvalid} style={{ background: loading || recoveryInvalid ? C.concrete : C.amber, color: loading ? C.muted : C.navy, border: "none", borderRadius: 12, padding: 13, fontSize: 14, fontWeight: 700, cursor: loading ? "default" : "pointer", marginTop: 4 }}>{loading ? "Updating password…" : "Update password"}</button>
            </form>
          )}

          {/* Password recovery complete */}
          {screen === "recoverySuccess" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 14, textAlign: "center" }}>
              <div style={{ fontSize: 32, color: C.moss }}>✓</div>
              <div style={{ fontWeight: 700, fontSize: 16, color: C.navy }}>Your password has been updated.</div>
              <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.5 }}>You can now continue using MyParkShare with your new password.</div>
              <button type="button" onClick={closeDialog} style={{ background: C.navy, color: C.white, border: "none", borderRadius: 12, padding: 13, fontSize: 14, fontWeight: 700, cursor: "pointer", marginTop: 4 }}>Continue</button>
            </div>
          )}

          {/* Sign up */}
          {screen === "signup" && (
            <form onSubmit={event => { event.preventDefault(); void submit(); }} noValidate style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <label htmlFor="ps-signup-name" style={lS}>Full name</label>
                <input id="ps-signup-name" name="name" autoComplete="name" required
                  style={iS(errors.name)} placeholder="Jane Smith" value={form.name}
                  onChange={event => upd("name", event.target.value)}
                  aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? "ps-signup-name-error" : undefined} />
                {errors.name && <div id="ps-signup-name-error" role="alert" style={{ color: C.red, fontSize: 11, marginTop: 3 }}>{errors.name}</div>}
              </div>
              <div>
                <label htmlFor="ps-signup-email" style={lS}>Email</label>
                <input id="ps-signup-email" name="email" type="email" autoComplete="email" required
                  style={iS(errors.email)} placeholder="you@example.com" value={form.email}
                  onChange={event => upd("email", event.target.value)}
                  aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "ps-signup-email-error" : undefined} />
                {errors.email && <div id="ps-signup-email-error" role="alert" style={{ color: C.red, fontSize: 11, marginTop: 3 }}>{errors.email}</div>}
              </div>
              <div>
                <label htmlFor="ps-signup-password" style={lS}>Password</label>
                <input id="ps-signup-password" name="password" type="password" autoComplete="new-password"
                  minLength={MIN_NEW_PASSWORD_LENGTH} required
                  style={iS(errors.password)} placeholder={`At least ${MIN_NEW_PASSWORD_LENGTH} characters`}
                  value={form.password} onChange={event => upd("password", event.target.value)}
                  aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? "ps-signup-password-error" : "ps-signup-password-hint"} />
                <div id="ps-signup-password-hint" style={{ fontSize: 11, color: C.muted, marginTop: 3 }}>Use 12 or more characters. Avoid common passwords and patterns; try several unrelated words.</div>
                {errors.password && <div id="ps-signup-password-error" role="alert" style={{ color: C.red, fontSize: 11, marginTop: 3 }}>{errors.password}</div>}
              </div>
              {authError && <div role="alert" style={{ color: C.red, fontSize: 12, textAlign: "center" }}>{authError}</div>}
              <button type="submit" disabled={loading} style={{ background: loading ? C.concrete : C.amber, color: loading ? C.muted : C.navy, border: "none", borderRadius: 12, padding: 13, fontSize: 14, fontWeight: 700, cursor: loading ? "default" : "pointer", marginTop: 4 }}>{loading ? "Creating account…" : "Create account →"}</button>
              <div style={{ textAlign: "center", fontSize: 12, color: C.muted }}>Already have an account? <button type="button" onClick={() => openAuthScreen("signin")} style={{ background: "none", border: "none", color: C.navy, fontWeight: 700, cursor: "pointer", fontSize: 12 }}>Sign in</button></div>
            </form>
          )}

          {/* Role picker */}
          {screen === "role" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ textAlign: "center", fontSize: 14, color: C.navy, fontWeight: 600, marginBottom: 6 }}>
                Hi {pendingUser?.name}! What would you like to do?
              </div>
              {[
                { role: "driver", icon: "🚗", title: "Find a driveway", sub: "Find hourly, daily, weekly or monthly private parking near you" },
                { role: "host", icon: "🏠", title: "List my driveway", sub: "Earn money renting out your empty driveway to drivers" },
              ].filter(r => signupRole !== "host" || r.role === "host").map(r => (
                <button key={r.role} onClick={() => pickRole(r.role)} style={{ background: C.white, border: "2px solid "+C.concrete, borderRadius: 16, padding: "16px 14px", cursor: "pointer", textAlign: "left", display: "flex", gap: 14, alignItems: "center" }}>
                  <div style={{ width: 52, height: 52, borderRadius: 14, background: "linear-gradient(135deg, "+C.navy+", #33465A)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26, flexShrink: 0 }}>{r.icon}</div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 15, color: C.navy, marginBottom: 3 }}>{r.title}</div>
                    <div style={{ fontSize: 12, color: C.muted, lineHeight: 1.4 }}>{r.sub}</div>
                  </div>
                  <div style={{ marginLeft: "auto", fontSize: 18, color: C.muted }}>›</div>
                </button>
              ))}
              <div style={{ textAlign: "center", fontSize: 11, color: C.muted, marginTop: 4 }}>Choose the option that best matches how you'll start.</div>
            </div>
          )}

          {/* Liability disclaimer — required before finalizing signup */}
          {screen === "disclaimer" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ fontWeight: 700, fontSize: 14, color: C.navy }}>{LEGAL_ACCEPTANCE_QA ? 'Your MyParkShare agreement' : 'Disclaimer of Liability'}</div>
              <div style={{ background: C.warmWhite, border: "1.5px solid "+C.concrete, borderRadius: 12, padding: "14px 16px", maxHeight: 220, overflowY: "auto", fontSize: 12.5, color: C.navy, lineHeight: 1.6 }}>
                {LEGAL_ACCEPTANCE_QA ? <>
                  <p>ESKA Technologies Inc. operates MyParkShare. Hosts supply the parking, and a confirmed booking creates a parking agreement between the Host and Driver.</p>
                  <p>Hosts must have authority to offer the space, describe it accurately and provide safe access. Drivers must use the selected space and leave by the confirmed departure.</p>
                  <p>Each party remains responsible for its own conduct and legal duties. Statutory consumer rights remain available. The linked policies explain payments, cancellations, safety, insurance and liability.</p>
                  <p>Creating an account does not reserve parking. You will review the exact space, times, price and cancellation deadline before booking.</p>
                </> : <>
                <p style={{ margin: "0 0 10px" }}>
                  MyParkShare is a booking platform, not an insurer or property manager. We connect driveway owners ("Hosts") with drivers ("Drivers") and are not a party to the parking arrangement between you.
                </p>
                <p style={{ margin: "0 0 10px" }}>
                  <strong>Drivers</strong> are responsible for their vehicle while parked, including any damage, theft, towing, or fines — even through no fault of their own.
                </p>
                <p style={{ margin: "0 0 10px" }}>
                  <strong>Hosts</strong> are responsible for their property and for accurately describing their listing.
                </p>
                <p style={{ margin: "0 0 10px" }}>
                  MyParkShare is not liable for damage, injury, disputes, or losses connected to a booking, to the fullest extent the law allows.
                </p>
                <p style={{ margin: 0 }}>
                  This is a summary. <a href={legalAgreementPath('liability')} target="_blank" rel="noopener noreferrer" style={{ color: C.navy, fontWeight: 700 }}>Read the full Disclaimer of Liability →</a>
                </p>
                </>}
              </div>
              <label style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: "pointer" }}>
                <input type="checkbox" checked={agreed} disabled={loading} onChange={e => { if (canAct() && !credentialAttempt.current?.pending) setAgreed(e.target.checked); }} style={{ marginTop: 2, width: 18, height: 18, flexShrink: 0, accentColor: C.navy, cursor: "pointer" }} />
                <span style={{ fontSize: 12.5, color: C.navy, lineHeight: 1.5 }}>
                  <LegalAgreementText role={pendingUser?.role} context="account"/>
                </span>
              </label>
              {authError && <div style={{ color: C.red, fontSize: 12, textAlign: "center" }}>{authError}</div>}
              <button onClick={finalizeSignup} disabled={!agreed || loading} style={{ background: agreed ? C.amber : C.concrete, color: agreed ? C.navy : C.muted, border: "none", borderRadius: 12, padding: 13, fontSize: 14, fontWeight: 700, cursor: agreed && !loading ? "pointer" : "not-allowed" }}>{loading ? "Creating account…" : "I Agree & Create Account"}</button>
            </div>
          )}

          {screen === "verify" && (
            <div style={{ textAlign: "center" }}>
              <p role="status" style={{ color: C.navy, fontSize: 14, lineHeight: 1.6 }}>If <strong>{pendingUser?.email}</strong> is eligible for a new account, check your inbox for a confirmation link.</p>
              <p role="note" style={{ color: C.navy, fontSize: 13, lineHeight: 1.6 }}><strong>Already registered?</strong> Sign in to your existing account, or reset your password. Repeating sign-up does not create another account.</p>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <button type="button" onClick={resendConfirmation} disabled={loading || emailBusy} style={{ background: C.navy, color: C.white, border: 0, borderRadius: 12, padding: "12px 22px", fontWeight: 700, cursor: resendLoading ? "default" : "pointer" }}>{resendLoading ? "Sending…" : "Resend confirmation email"}</button>
                {resendMessage && <div role="status" style={{ fontSize: 12, color: C.moss }}>{resendMessage}</div>}
                <button type="button" onClick={openVerificationSignIn} style={{ background: C.amber, color: C.navy, border: 0, borderRadius: 12, padding: "12px 22px", fontWeight: 700, cursor: "pointer" }}>Sign in to existing account</button>
                <button type="button" onClick={resetFromVerification} disabled={emailBusy} style={{ background: C.white, color: C.navy, border: "1px solid " + C.concrete, borderRadius: 12, padding: "12px 22px", fontWeight: 700, cursor: "pointer" }}>Reset password</button>
              </div>
            </div>
          )}

        </div>
      </div>
    </NativeDialog>
  );
}

function NativeDialog({ children, onClose, title, className, style, returnFocus }) {
  const dialogRef = React.useRef(null);
  const useDialogLayoutEffect = typeof document === "undefined" ? React.useEffect : React.useLayoutEffect;
  const controlsFor = dialog => [...dialog.querySelectorAll("button, a[href], input, select, textarea, [tabindex]")]
    .filter(control => control.tabIndex >= 0 && !control.matches(":disabled")
      && !control.closest("[hidden], [inert]") && control.getClientRects().length > 0);
  const keepFocusInside = dialog => {
    if (!dialog.contains(dialog.ownerDocument.activeElement)) controlsFor(dialog)[0]?.focus({ preventScroll: true });
  };
  useDialogLayoutEffect(() => {
    const dialog = dialogRef.current;
    const opener = dialog.ownerDocument.activeElement;
    // Native modality places the panel in the top layer and makes the page inert.
    dialog.showModal();
    keepFocusInside(dialog);
    return () => {
      dialog.close();
      const requested = returnFocus?.();
      const target = requested?.isConnected ? requested : opener;
      if (target?.isConnected) target.focus({ preventScroll: true });
    };
  }, []);
  // Screen/form changes can remove the focused control; preserve valid input focus.
  useDialogLayoutEffect(() => { keepFocusInside(dialogRef.current); });
  return <dialog ref={dialogRef} className={className} style={style} aria-label={title} aria-modal="true"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onKeyDown={event => {
      if (event.key !== "Tab") return;
      const dialog = event.currentTarget, controls = controlsFor(dialog);
      const first = controls[0], last = controls.at(-1), active = dialog.ownerDocument.activeElement;
      if (!first) { event.preventDefault(); return; }
      if (event.shiftKey && (active === first || active === dialog || !dialog.contains(active))) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (active === last || active === dialog || !dialog.contains(active))) {
        event.preventDefault(); first.focus();
      }
    }}>{children}</dialog>;
}

// ─── Header ───────────────────────────────────────────────────────────────────
// ─── Parker Help Assistant ─────────────────────────────────────────────────────
function ParkerHelp({ onHelpClick, onContactClick }) {
  const [open, setOpen] = useState(false);
  const [activeQ, setActiveQ] = useState(null);
  const panelId = useId();
  const trigger = useRef(null);
  const backButton = useRef(null);
  const topicButtons = useRef([]);
  const focusAfterChange = useRef(null);

  useEffect(() => {
    const target = focusAfterChange.current;
    focusAfterChange.current = null;
    if (!open || target === null) return;
    (target === "answer" ? backButton.current : topicButtons.current[target])?.focus();
  }, [open, activeQ]);

  const closeHelp = () => {
    setOpen(false);
    setActiveQ(null);
    focusAfterChange.current = null;
    trigger.current?.focus();
  };

  // Reserve space in document flow: help must never sit over maps, reviews or cards.
  return (
    <div className="ps-parker-help" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 60px", alignItems: "center", gap: 16, width: "100%", maxWidth: 1180, boxSizing: "border-box", padding: "20px 24px", margin: "0 auto", fontFamily: "'Poppins', sans-serif" }} onKeyDown={event => {
      if (event.key === "Escape" && open) { event.preventDefault(); closeHelp(); }
    }}>
      <div style={{ minWidth: 0, color: C.navy }}>
        <strong>Need a hand?</strong>
        <div style={{ fontSize: 13 }}>Ask Parker for help with MyParkShare.</div>
      </div>
      <button ref={trigger} type="button" aria-label="MyParkShare help" aria-expanded={open} aria-controls={panelId}
        onClick={() => { if (open) closeHelp(); else setOpen(true); }}
        style={{ width: 60, height: 60, borderRadius: "50%", background: C.amber, border: "3px solid " + C.white,
          boxShadow: "0 6px 20px rgba(0,0,0,0.3), 0 0 0 2px " + C.navy, cursor: "pointer",
          display: "flex", alignItems: "center", justifyContent: "center", padding: 0, overflow: "hidden", touchAction: "manipulation" }}>
        <img src={PARKER.icon} alt="Parker help" draggable={false} style={{ width: "100%", height: "100%", objectFit: "cover", pointerEvents: "none" }} />
      </button>
      {open && (
        <div id={panelId} role="region" aria-label="Ask Parker" style={{ gridColumn: "1 / -1", justifySelf: "end", width: "100%", minWidth: 0, maxWidth: 540, boxSizing: "border-box", background: C.white, borderRadius: 18, boxShadow: "0 8px 24px rgba(0,0,0,0.15)", border: "2px solid " + C.navy }}>
          <div style={{ background: "linear-gradient(135deg, " + C.navy + ", #33465A)", padding: "14px 16px", display: "flex", alignItems: "center", gap: 10, borderRadius: "16px 16px 0 0", position: "relative", zIndex: 1 }}>
            <div style={{ width: 68, height: 68, borderRadius: "50%", background: C.amber, border: "3px solid " + C.white, boxShadow: "0 0 0 2px " + C.navy, overflow: "hidden", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", position: "relative", zIndex: 2 }}>
              <img src={PARKER.icon} alt="Parker" style={{ width: "100%", height: "100%", objectFit: "cover", pointerEvents: "none" }} />
            </div>
            <div>
              <div style={{ color: C.white, fontWeight: 700, fontSize: 14 }}>Ask Parker</div>
              <div style={{ color: "rgba(255,255,255,0.65)", fontSize: 11 }}>Your MyParkShare helper</div>
            </div>
            <button type="button" aria-label="Close Parker help" onClick={closeHelp} style={{ marginLeft: "auto", background: "rgba(255,255,255,0.15)", border: "none", borderRadius: "50%", width: 44, height: 44, cursor: "pointer", color: C.white, fontSize: 14, flexShrink: 0 }}>×</button>
          </div>

          <div style={{ padding: "14px 16px" }}>
            {activeQ === null ? (
              <>
                <div style={{ fontSize: 12, color: C.muted, marginBottom: 10 }}>Hi, I'm Parker! What can I help with?</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {HELP_TOPICS.map((t, i) => (
                    <button key={i} ref={node => { topicButtons.current[i] = node; }} type="button" onClick={() => { focusAfterChange.current = "answer"; setActiveQ(i); }} style={{ textAlign: "left", background: C.warmWhite, border: "1.5px solid " + C.concrete, borderRadius: 10, padding: "10px 12px", fontSize: 12.5, color: C.navy, fontWeight: 600, cursor: "pointer" }}>
                      {t.q}
                    </button>
                  ))}
                </div>
                <button onClick={onHelpClick} style={{ width: "100%", marginTop: 12, background: C.navy, color: C.white, border: "none", borderRadius: 10, padding: "10px 12px", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>
                  View all Help &amp; FAQ →
                </button>
              </>
            ) : (
              <div>
                <button ref={backButton} type="button" onClick={() => { focusAfterChange.current = activeQ; setActiveQ(null); }} style={{ background: "none", border: "none", color: C.muted, fontSize: 11, cursor: "pointer", padding: 0, marginBottom: 10 }}>← Back to topics</button>
                <div style={{ fontWeight: 700, color: C.navy, fontSize: 13, marginBottom: 8 }}>{HELP_TOPICS[activeQ].q}</div>
                <div style={{ background: C.mossLight, border: "1px solid " + C.moss, borderRadius: 10, padding: "12px 14px", color: C.navy, fontSize: 13, lineHeight: 1.5 }}>
                  {HELP_TOPICS[activeQ].a}
                </div>
                <button onClick={onContactClick} style={{ width: "100%", marginTop: 10, background: C.amber, color: C.navy, border: "none", borderRadius: 10, padding: "10px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
                  Still need help? Contact Us →
                </button>
                <button onClick={onHelpClick} style={{ width: "100%", marginTop: 8, background: "transparent", color: C.navy, border: "1.5px solid " + C.navy, borderRadius: 10, padding: "9px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
                  View all Help &amp; FAQ →
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Footer — Contact Us / Legal & T&C, same size/design as the header buttons,
// left/right aligned to mirror Sign in / Join free above ─────────────────────
function HomeFooter({ onLegalClick, onContactClick, onTrustClick, onAboutClick, onHelpClick, onHostClick, onDriverClick, hostFirst = false }) {
  const socialIconStyle = {
    width: 30, height: 30, borderRadius: "50%", display: "grid", placeItems: "center",
    border: "1px solid rgba(255,255,255,.28)", color: C.white, fontSize: 12,
    fontWeight: 800, textDecoration: "none", boxSizing: "border-box",
  };

  return (
    <footer className="ps-footer ps-footer-v2">
      <div className="ps-footer-v2-inner">
        <div className="ps-footer-v2-brand">
          <button className="ps-footer-v2-logo" onClick={onAboutClick} aria-label="About MyParkShare">
            <img src="/brand/myparkshare-logo-hd.webp" width="1919" height="820" alt="MyParkShare" loading="lazy" decoding="async" />
          </button>
          <p>Share your space. Find your place.</p>
          <div className="ps-footer-v2-social" aria-label="MyParkShare social channels">
            <a href="https://www.instagram.com/myparkshare/" target="_blank" rel="noopener noreferrer" aria-label="MyParkShare on Instagram" title="Instagram" style={socialIconStyle}>◎</a>
            {/* BUG-005141: the supplied Facebook destination has not been independently verified.
                Keep the icon in the footer, but never send visitors to an unconfirmed page.
                Restore a real <a> only after the official public page is confirmed. */}
            <span aria-label="MyParkShare Facebook link being verified" title="Facebook link being verified" aria-disabled="true" style={{ ...socialIconStyle, opacity: 0.45, cursor: "default" }}>f</span>
            <a href="https://www.youtube.com/@ParkerParksHere" target="_blank" rel="noopener noreferrer" aria-label="MyParkShare on YouTube" title="YouTube" style={socialIconStyle}>▶</a>
            <span aria-label="X link coming soon" title="X link coming soon" aria-disabled="true" style={{ ...socialIconStyle, opacity: 0.45, cursor: "default" }}>𝕏</span>
            <span aria-label="LinkedIn link coming soon" title="LinkedIn link coming soon" aria-disabled="true" style={{ ...socialIconStyle, opacity: 0.45, cursor: "default" }}>in</span>
          </div>
        </div>

        <div className="ps-footer-v2-column">
          <strong>Explore</strong>
          {hostFirst ? <>
            <button onClick={onHostClick}>Host</button>
            <button onClick={onDriverClick}>Driver</button>
          </> : <>
            <button onClick={onDriverClick}>Driver</button>
            <button onClick={onHostClick}>Host</button>
          </>}
          <button onClick={onAboutClick}>About Us</button>
          <button onClick={onTrustClick}>Trust &amp; Safety</button>
        </div>

        <div className="ps-footer-v2-column">
          <strong>Support</strong>
          <button onClick={onHelpClick}>Help &amp; FAQ</button>
          <button onClick={onContactClick}>Contact Us</button>
        </div>

        <div className="ps-footer-v2-column">
          <strong>Legal</strong>
          {LEGAL_POLICY_PREVIEW ? <>
            <button onClick={() => onLegalClick?.("terms")}>Terms of Service</button>
            <button onClick={() => onLegalClick?.("payments")}>Payments &amp; Host Payouts</button>
            <button onClick={() => onLegalClick?.("cancellations")}>Cancellations &amp; Refunds</button>
            <button onClick={() => onLegalClick?.("liability")}>Safety &amp; Liability</button>
            <button onClick={() => onLegalClick?.("privacy")}>Privacy Policy</button>
          </> : <>
            <button onClick={() => onLegalClick?.("terms")}>Terms &amp; Conditions</button>
            <button onClick={() => onLegalClick?.("privacy")}>Privacy Policy</button>
          </>}
        </div>
      </div>
      <div className="ps-footer-v2-bottom">
        <div>© 2026 MyParkShare. All rights reserved.</div>
        <div className="ps-footer-v2-powered" aria-label="Powered by ESKA Technologies">
          <span>Powered by</span>
          <span className="ps-footer-v2-powered-logo">
            <img src="/brand/eska-footer.webp" width="400" height="76" alt="ESKA Technologies" loading="lazy" decoding="async" />
          </span>
        </div>
      </div>
    </footer>
  );
}

// Render outside the scrolling nav row so the submenu remains visible on phones.
function DiscoverNav({ tab, onTabChange, signedIn = false }) {
  const [position, setPosition] = useState(null);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const panelId = useId();
  const active = ["Discover", "Restaurants", "Events & Festivals"].includes(tab);

  useEffect(() => { setPosition(null); }, [tab]);
  useEffect(() => {
    if (!position) return;
    panelRef.current?.querySelector("a")?.focus();
    const dismiss = event => {
      if (!triggerRef.current?.contains(event.target) && !panelRef.current?.contains(event.target)) setPosition(null);
    };
    const escape = event => {
      if (event.key === "Escape") {
        event.preventDefault();
        setPosition(null);
        triggerRef.current?.focus();
      }
    };
    const close = () => setPosition(null);
    const scroll = event => { if (!panelRef.current?.contains(event.target)) close(); };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", close);
    document.addEventListener("scroll", scroll, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", close);
      document.removeEventListener("scroll", scroll, true);
    };
  }, [position]);

  const toggle = () => {
    if (position) { setPosition(null); return; }
    const rect = triggerRef.current.getBoundingClientRect();
    const width = Math.min(240, window.innerWidth - 24);
    const height = 124;
    const top = rect.bottom + height + 8 <= window.innerHeight ? rect.bottom + 8 : Math.max(12, rect.top - height - 8);
    setPosition({ width, left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)), top });
  };

  return (
    <>
      <button type="button" ref={triggerRef} onClick={toggle} aria-expanded={!!position} aria-controls={position ? panelId : undefined}
        className={`ps-discover-nav-trigger ${signedIn ? "is-signed-in" : "ps-shared-nav-pill"}${active ? " is-active" : ""}`}>
        Discover <span aria-hidden="true">{position ? "▴" : "▾"}</span>
      </button>
      {position && createPortal(
        <nav id={panelId} ref={panelRef} className="ps-discover-submenu" aria-label="Discover categories" style={position}>
          {[{ tab: "Restaurants", path: "/discover/restaurants", icon: "🍽️" }, { tab: "Events & Festivals", path: "/discover/festivals", icon: "🎟️" }].map(item => (
            <a key={item.tab} href={item.path} aria-current={tab === item.tab ? "page" : undefined} onClick={event => {
              if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              setPosition(null);
              onTabChange(item.tab);
            }}><span aria-hidden="true">{item.icon}</span>{item.tab}</a>
          ))}
        </nav>, document.body
      )}
    </>
  );
}

function Header({ tab, onTabChange, onLogoClick, user, onShowAuth, onSignOut, onHostClick, onAboutClick, onTrustClick, onHelpClick, isLandingPage = false }) {
  const [dashboardMenuOpen, setDashboardMenuOpen] = useState(false);
  const [dashboardNavOpen, setDashboardNavOpen] = useState(false);
  const roleTabs = user?.role === "host"
    ? ["Browse", "Discover", "Host Dashboard", "List Your Driveway", "Messages", "My Bookings", "Transactions", "Profile"]
    : ["Browse", "Discover", "My Bookings", "Messages", "Transactions", "Profile"];
  const tabs = user?.canReviewHostApplications ? [...roleTabs, "Host approvals"] : roleTabs;
  // The compact account header belongs only to the in-app Host Dashboard.
  // Returning home must always restore the shared branded site header, even
  // when the last selected app tab was Host Dashboard.
  const dashboardMobileHeader = !isLandingPage && !!user && tab === "Host Dashboard";

  useEffect(() => { setDashboardMenuOpen(false); setDashboardNavOpen(false); }, [tab, user?.id]);

  return (
    <header className={`ps-header${dashboardMobileHeader ? " ps-header-dashboard" : ""}`} style={{ background: C.navy, fontFamily: "'Poppins', sans-serif", position: "sticky", top: 0, zIndex: 100, boxShadow: "0 2px 10px rgba(0,0,0,0.2)" }}>
      <a className="ps-skip-link" href="#main-content" onClick={event => {
        const content = document.getElementById("main-content");
        if (!content) return;
        event.preventDefault();
        // Keep the target below the current desktop/mobile sticky header.
        const headerHeight = event.currentTarget.closest("header")?.getBoundingClientRect().height || 0;
        content.style.scrollMarginTop = `${Math.ceil(headerHeight) + 8}px`;
        content.focus({ preventScroll: true });
        content.scrollIntoView({ block: "start", behavior: "instant" });
      }}>Skip to main content</a>
      {/* Authored static CSS: preserve raw selectors/quotes across SSR hydration. */}
      <style dangerouslySetInnerHTML={{__html: `
        /* One header system for every public MyParkShare page. */
        .ps-mobile-header-row { display: none !important; }
        .ps-dashboard-mobile-header-row { display: none !important; }
        .ps-desktop-guest-header { display: grid !important; }
        .ps-desktop-guest-nav { overflow: visible; }

        /* All five public navigation pills are intentionally identical. */
        .ps-shared-nav-pill {
          width: 92px !important;
          min-width: 92px !important;
          max-width: 92px !important;
          height: 28px !important;
          min-height: 28px !important;
          padding: 0 8px !important;
          box-sizing: border-box !important;
          flex: 0 0 92px !important;
        }

        @media (max-width: 760px) {
          /* Mobile gets one clean top row — never the desktop logo/auth duplicates. */
          .ps-mobile-header-row {
            display: grid !important;
            min-height: 78px;
            padding: 8px 12px !important;
          }

          .ps-desktop-guest-header {
            display: flex !important;
            width: 100% !important;
            max-width: none !important;
            padding: 8px 10px 10px !important;
            margin: 0 !important;
            box-sizing: border-box !important;
          }

          /* Hide duplicate desktop logo + auth buttons on mobile. */
          .ps-desktop-guest-header > .ps-desktop-logo,
          .ps-desktop-guest-header > .ps-desktop-auth-actions {
            display: none !important;
          }

          /* Keep all five pills same size and let the row scroll instead of colliding. */
          .ps-desktop-guest-nav {
            width: 100% !important;
            display: flex !important;
            justify-content: flex-start !important;
            gap: 8px !important;
            overflow-x: auto !important;
            overflow-y: hidden !important;
            padding: 3px 3px 5px !important;
            scrollbar-width: none;
            -webkit-overflow-scrolling: touch;
          }

          .ps-desktop-guest-nav::-webkit-scrollbar { display: none; }

          .ps-signed-nav {
            justify-content: flex-start !important;
          }

          .ps-shared-nav-pill {
            width: 104px !important;
            min-width: 104px !important;
            max-width: 104px !important;
            height: 32px !important;
            min-height: 32px !important;
            flex: 0 0 104px !important;
            font-size: 10px !important;
          }

          /* Mobile page navigation and account details have separate menus. */
          .ps-header-dashboard .ps-mobile-header-row {
            display: none !important;
          }

          .ps-header-dashboard .ps-dashboard-mobile-header-row {
            min-height: 62px;
            display: flex !important;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            padding: 8px 14px;
          }

          .ps-header-dashboard .ps-dashboard-menu-account {
            display: none !important;
          }

          .ps-header-dashboard .ps-signed-nav {
            display: none !important;
            flex-wrap: wrap;
            gap: 7px !important;
            padding: 4px 12px 12px !important;
          }

          .ps-header-dashboard .ps-signed-nav.is-open {
            display: flex !important;
          }

          .ps-header-dashboard .ps-dashboard-menu-account.is-open {
            width: 100%;
            display: flex !important;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            box-sizing: border-box;
            padding: 4px 14px 12px;
            border-bottom: 1px solid rgba(255,255,255,0.16);
            margin-bottom: 2px;
          }
        }
      `}} />
      {dashboardMobileHeader && (
        <div className="ps-dashboard-mobile-header-row">
          <button onClick={onLogoClick} aria-label="MyParkShare home" style={{ width: 190, maxWidth: "62vw", minWidth: 0, flex: "0 1 190px", minHeight: 44, padding: 0, border: "none", background: "transparent", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "flex-start" }}>
            <img src="/brand/myparkshare-logo-hd.webp" alt="MyParkShare" style={{ display: "block", width: "100%", height: 80, objectFit: "contain", objectPosition: "left center" }} />
          </button>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
            <button type="button" onClick={() => { setDashboardNavOpen(v => !v); setDashboardMenuOpen(false); }} aria-label="Navigation menu" aria-controls="ps-account-navigation" aria-expanded={dashboardNavOpen} style={{ width: 44, minHeight: 44, padding: 0, borderRadius: 10, border: "1px solid rgba(255,255,255,0.28)", background: dashboardNavOpen ? "rgba(255,255,255,0.14)" : "transparent", color: C.white, fontSize: 22, lineHeight: 1, cursor: "pointer" }}>{dashboardNavOpen ? "×" : "☰"}</button>
            <button type="button" onClick={() => { setDashboardMenuOpen(v => !v); setDashboardNavOpen(false); }} aria-label="Account menu" aria-controls="ps-dashboard-account" aria-expanded={dashboardMenuOpen} style={{ minWidth: 76, minHeight: 44, padding: "8px 10px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.28)", background: dashboardMenuOpen ? "rgba(255,255,255,0.14)" : "transparent", color: C.white, fontSize: 12, fontWeight: 600, cursor: "pointer" }}>Account {dashboardMenuOpen ? "▴" : "▾"}</button>
          </div>
        </div>
      )}
      {/* Top row: logo + user */}
      <div className="ps-header-row ps-mobile-header-row" style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", padding: "10px 16px", gap: 8 }}>
        <div style={{ display: "flex", justifyContent: "flex-start" }}>
          {!user && <button onClick={onShowAuth} style={{ background: C.amber, color: C.navy, border: "2px solid "+C.navy, boxShadow: "0 0 0 2px " + C.white, borderRadius: 8, width: 70, height: 38, fontSize: 11, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}>Sign in</button>}
        </div>
        <button onClick={onLogoClick} aria-label="MyParkShare home" style={{ background: "none", border: "none", padding: 0, cursor: "pointer", display: "flex", alignItems: "center", gap: 8, justifySelf: "center" }}>
          <div style={{ display: "inline-block", textAlign: "center" }}>
            <div style={{ display: "inline-flex", alignItems: "center" }}>
              <div style={{ width: 62, height: 62, borderRadius: "50%", background: C.amber, border: "3px solid " + C.white, boxShadow: "0 0 0 2px " + C.navy, overflow: "hidden", flexShrink: 0, zIndex: 2, position: "relative" }}>
                <img src={PARKER.icon} alt="Parker" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              </div>
              <div style={{ display: "inline-flex", flexDirection: "column", justifyContent: "center", background: C.amber, border: "2px solid " + C.navy, boxShadow: "0 0 0 2px " + C.white, borderRadius: 9, padding: "5px 14px 4px 22px", marginLeft: -18 }}>
                <span style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 700, fontSize: 19, color: C.navy, lineHeight: 1 }}>MyPark<span style={{ color: C.white }}>Share</span></span>
                <div style={{ height: 1.5, background: C.navy, opacity: 0.6, marginTop: 3 }} />
              </div>
            </div>
          </div>
        </button>
        {user ? (
          <div style={{ display: "flex", alignItems: "center", gap: 8, justifySelf: "end" }}>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: C.white }}>{user.name}</div>
              <div style={{ fontSize: 10, color: C.amber, fontWeight: 600 }}>{user.role === "host" ? "🏠 Host" : "🚗 Driver"}</div>
            </div>
            <button onClick={onSignOut} style={{ background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.25)", borderRadius: 8, padding: "4px 10px", fontSize: 11, color: "rgba(255,255,255,0.7)", cursor: "pointer" }}>Sign out</button>
          </div>
        ) : (
          <div style={{ display: "flex", justifySelf: "end" }}>
            <button onClick={onShowAuth} style={{ background: C.amber, color: C.navy, border: "2px solid "+C.navy, boxShadow: "0 0 0 2px " + C.white, borderRadius: 8, width: 70, height: 38, fontSize: 11, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}>Join free</button>
          </div>
        )}
      </div>
      {!user && (onHostClick || onAboutClick || onTrustClick || onHelpClick) && (
        <div
          className="ps-desktop-guest-header"
          style={{
            width: "100%",
            maxWidth: 1180,
            margin: "0 auto",
            padding: "9px 18px",
            boxSizing: "border-box",
            display: "grid",
            gridTemplateColumns: "148px minmax(0, 1fr) 128px",
            alignItems: "center",
            columnGap: 14,
          }}
        >
          <button
            className="ps-desktop-logo"
            onClick={onLogoClick}
            aria-label="MyParkShare home"
            style={{
              width: 148,
              height: 36,
              padding: 0,
              margin: 0,
              border: "none",
              background: "transparent",
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-start",
              cursor: "pointer",
              flexShrink: 0,
            }}
          >
            <div
              className="ps-desktop-logo-icon"
              style={{
                width: 36,
                height: 36,
                minWidth: 36,
                minHeight: 36,
                borderRadius: "50%",
                overflow: "hidden",
                background: C.amber,
                border: "2px solid " + C.white,
                boxShadow: "0 0 0 1.5px " + C.navy,
                position: "relative",
                zIndex: 2,
                boxSizing: "border-box",
              }}
            >
              <img
                src={PARKER.icon}
                alt=""
                style={{
                  width: "100%",
                  height: "100%",
                  display: "block",
                  objectFit: "cover",
                }}
              />
            </div>
            <div
              className="ps-desktop-logo-wordmark"
              style={{
                height: 28,
                width: 116,
                marginLeft: -7,
                padding: "0 10px 0 13px",
                boxSizing: "border-box",
                borderRadius: 7,
                background: C.amber,
                border: "2px solid " + C.white,
                boxShadow: "0 0 0 1.5px " + C.navy,
                color: C.navy,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: "'Poppins', sans-serif",
                fontWeight: 800,
                fontSize: 15,
                lineHeight: 1,
                whiteSpace: "nowrap",
              }}
            >
              MyPark<span style={{ color: C.navy }}>Share</span>
            </div>
          </button>
          <nav
            className="ps-desktop-guest-nav"
            aria-label="Primary navigation"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              minWidth: 0,
              flexWrap: "nowrap",
            }}
          >
            {[
              ...(isLandingPage ? [{ label: "Become a Host", onClick: onHostClick, show: !!onHostClick }] : []),
              { label: "Find Parking", onClick: () => onTabChange("Browse"), show: true },
              { label: "Discover", onClick: () => onTabChange("Discover"), show: true },
              ...(!isLandingPage ? [{ label: "Become a Host", onClick: onHostClick, show: !!onHostClick }] : []),
              { label: "About", onClick: onAboutClick, show: !!onAboutClick },
              { label: "Trust & Safety", onClick: onTrustClick, show: !!onTrustClick },
              { label: "Help", onClick: onHelpClick, show: !!onHelpClick },
            ].filter(item => item.show).map(item => item.label === "Discover" ? (
              <DiscoverNav key={item.label} tab={tab} onTabChange={onTabChange} />
            ) : (
              <button
                key={item.label}
                className="ps-shared-nav-pill"
                onClick={item.onClick}
                style={{
                  width: 92,
                  minWidth: 92,
                  maxWidth: 92,
                  height: 28,
                  minHeight: 28,
                  padding: "0 8px",
                  boxSizing: "border-box",
                  background: C.amber,
                  color: C.navy,
                  border: "2px solid " + C.white,
                  boxShadow: "0 0 0 2px " + C.navy,
                  borderRadius: 999,
                  fontFamily: "'Poppins', sans-serif",
                  fontSize: 9,
                  fontWeight: 700,
                  lineHeight: 1,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  flex: "0 0 92px",
                }}
              >
                {item.label}
              </button>
            ))}
          </nav>
          <div
            className="ps-desktop-auth-actions"
            style={{
              width: 128,
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: 8,
              flexShrink: 0,
            }}
          >
            <button className="ps-desktop-signin" onClick={onShowAuth}>Sign in</button>
            <button className="ps-desktop-join" onClick={onShowAuth}>Join free</button>
          </div>
        </div>
      )}
      {/* Nav tabs — only shown once signed in; guests reach Browse via the landing page actions instead */}
      {dashboardMobileHeader && (
        <div id="ps-dashboard-account" className={`ps-dashboard-menu-account${dashboardMenuOpen ? " is-open" : ""}`} style={{ display: "none" }}>
          <div>
            <div style={{ color: C.white, fontSize: 12, fontWeight: 700 }}>{user.name}</div>
            <div style={{ color: C.amber, fontSize: 10, fontWeight: 600 }}>🏠 Host</div>
          </div>
          <button onClick={() => { setDashboardMenuOpen(false); onSignOut?.(); }} style={{ minHeight: 38, padding: "6px 12px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.25)", background: "rgba(255,255,255,0.1)", color: C.white, fontSize: 10, fontWeight: 600, cursor: "pointer" }}>Sign out</button>
        </div>
      )}
      {user && (
        <nav id="ps-account-navigation" className={`ps-signed-nav${dashboardMobileHeader && dashboardNavOpen ? " is-open" : ""}`} aria-label="Page navigation" style={{ display: "flex", justifyContent: "center", overflowX: "auto", gap: 6, padding: "0 12px 10px", scrollbarWidth: "none" }}>
          {tabs.map(t => t === "Discover" ? (
            <DiscoverNav key={t} tab={tab} signedIn onTabChange={nextTab => { setDashboardMenuOpen(false); setDashboardNavOpen(false); onTabChange(nextTab); }} />
          ) : (
            <button key={t} aria-label={t === "Profile" && user.role === "driver" && !user.profileComplete ? "Profile — setup incomplete" : t} onClick={() => { setDashboardMenuOpen(false); setDashboardNavOpen(false); onTabChange(t); }} style={{ flexShrink: 0, minHeight: 36, background: tab === t ? C.amber : "transparent", color: tab === t ? C.navy : "rgba(255,255,255,0.8)", border: "2px solid " + (tab === t ? C.white : "rgba(255,255,255,0.35)"), borderRadius: 20, padding: "5px 13px", fontSize: 11, fontWeight: tab === t ? 700 : 500, cursor: "pointer", whiteSpace: "nowrap" }}>{t === "Profile" && user.role === "driver" && !user.profileComplete ? "Profile •" : t}</button>
          ))}
        </nav>
      )}
      {/* Lane-line divider */}
      <div style={{ borderTop: "3px solid " + C.amber, opacity: 0.55 }} />
    </header>
  );
}

// ─── Landing Page — the first thing people see ─────────────────────────────────
// Single composite hero image (Parker + welcome text + both bars + trust bar,
// exactly as approved) embedded directly — no separate file uploads, ever.
// Two invisible buttons sit on top, positioned by percentage so they track
// the "Search an address" and "Use my current location" bars at any screen size.
// ─── Landing Page — the first thing people see ─────────────────────────────────
// Split into two images: brand/welcome on top, action buttons below.
// Bottom image still has the two invisible clickable overlays positioned by %.
const LANDING_BRAND = "/parker/parker-landing-brand.jpeg";
const LANDING_ACTION = "/parker/parker-landing-action.jpeg";

// A genuinely interactive "wow" moment: a live earnings calculator, rather
// than a static number or (worse) fabricated demand data. Uses the same
// $12/hr baseline and ~15-day/month fill assumption used elsewhere in the
// app's own earnings estimates, so the numbers stay internally consistent.
function EarningsCalculator() {
  const [hours, setHours] = useState(3);
  const [demand, setDemand] = useState(false);
  const RATE = 12, FILL_DAYS = 15, DEMAND_MULTIPLIER = 1.35;
  const monthly = Math.round(hours * RATE * FILL_DAYS * (demand ? DEMAND_MULTIPLIER : 1));
  const annual = monthly * 12;

  return (
    <div style={{ background: C.navy, borderRadius: 18, padding: "22px 20px", textAlign: "center" }}>
      <div style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 700, fontSize: 11, color: C.amber, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 4 }}>Try it yourself</div>
      <div style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 700, fontSize: 15, color: C.white, marginBottom: 18 }}>How much could your driveway earn?</div>

      <div style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 800, fontSize: 36, color: C.amber, lineHeight: 1 }}>{money(annual)}</div>
      <div style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 500, fontSize: 12, color: "rgba(255,255,255,0.7)", marginTop: 3, marginBottom: 20 }}>estimated per year ({money(monthly)}/mo)</div>

      <div style={{ textAlign: "left", marginBottom: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
          <span style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 600, fontSize: 12.5, color: "rgba(255,255,255,0.85)" }}>Hours available per day</span>
          <span style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 700, fontSize: 12.5, color: C.amber }}>{hours} hr{hours !== 1 ? "s" : ""}</span>
        </div>
        <input
          type="range" min={1} max={12} step={1} value={hours}
          onChange={e => setHours(Number(e.target.value))}
          style={{ width: "100%", accentColor: C.amber, cursor: "pointer" }}
        />
      </div>

      <button
        onClick={() => setDemand(d => !d)}
        style={{
          display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%",
          background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.18)", borderRadius: 10,
          padding: "10px 14px", cursor: "pointer", fontFamily: "'Poppins', sans-serif",
        }}
      >
        <span style={{ fontWeight: 600, fontSize: 12.5, color: "rgba(255,255,255,0.85)", textAlign: "left" }}>Near a stadium, venue, or downtown core?</span>
        <span style={{
          width: 38, height: 22, borderRadius: 20, background: demand ? C.amber : "rgba(255,255,255,0.25)",
          position: "relative", flexShrink: 0, marginLeft: 10, transition: "background 0.15s",
        }}>
          <span style={{
            position: "absolute", top: 2, left: demand ? 18 : 2, width: 18, height: 18, borderRadius: "50%",
            background: C.white, transition: "left 0.15s",
          }} />
        </span>
      </button>

      <p style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 400, fontSize: 10, color: "rgba(255,255,255,0.55)", margin: "14px 0 0", lineHeight: 1.5 }}>
        Estimate only, based on a $12.00/hr average rate and ~15 booked days/month. Actual earnings vary.
      </p>
    </div>
  );
}

// Reusable so both the homepage teaser and the dedicated Host page show
// identical, non-duplicated earnings content.
function PotentialEarningsSection() {
  return (
    <div className="ps-earnings-section" style={{ maxWidth: 460, margin: "0 auto", padding: "26px 24px 6px" }}>
      <div className="ps-earnings-heading" style={{ textAlign: "center", marginBottom: 16 }}>
        <div style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 800, fontSize: 21, color: C.navy }}>💰 Potential Earnings</div>
        <div style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 500, fontSize: 13, color: C.muted, marginTop: 2 }}>See what your driveway could make</div>
      </div>
      <div className="ps-earnings-layout">
        <div className="ps-earnings-calculator" style={{ marginBottom: 14 }}>
          <EarningsCalculator />
        </div>
        <div className="ps-earnings-scenarios" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {[
          { label: "2 hours/day", detail: "A couple hours after work or on weekends", low: 150, high: 300 },
          { label: "During work hours", detail: "9am–5pm on weekdays, while you're out", low: 300, high: 600 },
          { label: "Near a stadium or venue", detail: "Game days and events nearby", low: 400, high: 900 },
        ].map((row, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, background: C.white, border: "1.5px solid " + C.concrete, borderRadius: 14, padding: "14px 16px" }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 700, fontSize: 14.5, color: C.navy }}>{row.label}</div>
              <div style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 400, fontSize: 11.5, color: C.muted, marginTop: 1 }}>{row.detail}</div>
            </div>
            <div style={{ flexShrink: 0, textAlign: "right" }}>
              <div style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 800, fontSize: 16, color: C.navy, whiteSpace: "nowrap" }}>
                {money(row.low)}–{money(row.high)}<span style={{ fontWeight: 600, fontSize: 10.5, color: C.muted }}>/mo</span>
              </div>
              <Badge color={C.moss}>est.</Badge>
            </div>
          </div>
        ))}
        </div>
      </div>
      <p style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 400, fontSize: 10.5, color: C.muted, textAlign: "center", margin: "12px 0 0", lineHeight: 1.5 }}>
        *Estimates only. Actual earnings vary by location, demand, and availability.
      </p>
    </div>
  );
}

function FoundingHostsCard({ onShowAuth }) {
  return (
    <div className="ps-founding-hosts" style={{ maxWidth: 460, margin: "0 auto", padding: "22px 24px 0" }}>
      <div style={{ background: C.navy, borderRadius: 16, padding: "20px 20px", textAlign: "center" }}>
        <div style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 700, fontSize: 11, color: C.amber, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 6 }}>Limited spots</div>
        <div style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 800, fontSize: 20, color: C.white, lineHeight: 1.25, marginBottom: 6 }}>Join our Founding Hosts</div>
        <p style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 500, fontSize: 13, color: "rgba(255,255,255,0.8)", lineHeight: 1.55, margin: "0 0 16px" }}>
          Be one of the first driveways on MyParkShare and help shape the platform from day one.
        </p>
        <button onClick={onShowAuth} style={{ background: C.amber, color: C.navy, border: "none", borderRadius: 12, padding: "12px 26px", fontFamily: "'Poppins', sans-serif", fontSize: 13.5, fontWeight: 700, cursor: "pointer" }}>Become a Founding Host →</button>
      </div>
    </div>
  );
}

function NotFoundPage() {
  return (
    <div style={{minHeight: "100vh", background: C.warmWhite, color: C.navy, fontFamily: "'Poppins', sans-serif"}}>
      <header style={{background: C.navy, padding: 24, textAlign: "center"}}>
        <a href="/" aria-label="MyParkShare home"><img src="/brand/myparkshare-logo-hd.webp" alt="MyParkShare" style={{width: "100%", maxWidth: 300, height: "auto"}} /></a>
      </header>
      <main id="main-content" tabIndex={-1} style={{maxWidth: 640, margin: "0 auto", padding: "56px 24px"}}>
        <p style={{fontWeight: 800}}>404</p>
        <h1>Page not found</h1>
        <p>That address does not lead to a MyParkShare page. You can find parking or return to the homepage.</p>
        <nav aria-label="Find your way" style={{display: "flex", flexWrap: "wrap", gap: 12, marginTop: 24}}>
          <a href="/parking" style={{display: "inline-flex", alignItems: "center", minHeight: 44, padding: "0 20px", background: C.amber, color: C.navy, border: "2px solid " + C.navy, borderRadius: 10, fontWeight: 700}}>Find Parking</a>
          <a href="/" style={{display: "inline-flex", alignItems: "center", minHeight: 44, padding: "0 20px", color: C.navy, border: "2px solid " + C.navy, borderRadius: 10, fontWeight: 700}}>Home</a>
        </nav>
      </main>
    </div>
  );
}

function LandingPage({ onSearchAddress, onUseLocation, tab, onTabChange, onLogoClick, user, onShowAuth, onSignOut, onLegalClick, onContactClick, onTrustClick, onHostClick, onDriverClick, onAboutClick, onHelpClick }) {
  return (
    <div className="ps-landing-page ps-home-v2">
      <Header
        isLandingPage
        tab={tab}
        onTabChange={onTabChange}
        onLogoClick={onLogoClick}
        user={user}
        onShowAuth={onShowAuth}
        onSignOut={onSignOut}
        onHostClick={onHostClick}
        onAboutClick={onAboutClick}
        onTrustClick={onTrustClick}
        onHelpClick={onHelpClick}
      />
      <main id="main-content" tabIndex={-1}>

      {/* Section 1 — Hero */}
      <section className="ps-home-v2-hero">
        <div className="ps-home-v2-hero-copy">
          <div className="ps-home-v2-eyebrow">MYPARKSHARE</div>
          <h1>Your spot. Their destination. <span>MyParkShare.</span></h1>
          <p>Find convenient parking when you need it, or turn your unused driveway into extra income.</p>
          <div className="ps-home-v2-actions">
            <button className="ps-home-v2-secondary" onClick={onHostClick}>Become a Host</button>
            <button className="ps-home-v2-primary" onClick={onDriverClick}>Find Parking</button>
          </div>
        </div>
        <div className="ps-home-v2-hero-art">
          <div className="ps-home-v2-parker-card">
            <picture style={{display: "contents"}}>
              <source type="image/avif" srcSet={HOME_HERO_AVIF_SRC_SET} sizes={HOME_HERO_IMAGE.sizes} />
              <img
                {...HOME_HERO_IMAGE}
                alt="William and Parker welcoming MyParkShare Drivers and Hosts"
                className="ps-responsive-mascot ps-mascot-home-hero"
                loading="eager"
                fetchPriority="high"
                decoding="async"
                draggable={false}
              />
            </picture>
          </div>
        </div>
      </section>

      {/* Section 2 — Host vs Driver */}
      <section className="ps-home-v2-section ps-home-v2-paths">
        <div className="ps-home-v2-section-heading">
          <div className="ps-home-v2-eyebrow">TWO WAYS TO MYPARKSHARE</div>
          <h2>Choose the path that fits you.</h2>
        </div>
        <div className="ps-home-v2-two-col">
          <article className="ps-home-v2-path-card ps-home-v2-host-card">
            <div className="ps-home-v2-card-icon">🏠</div>
            <div className="ps-home-v2-card-label">HOST</div>
            <h3>Put your driveway to work.</h3>
            <p>List your available parking space, choose when it's available, and earn extra income when Drivers book.</p>
            <button onClick={onHostClick}>Become a Host →</button>
          </article>
          <article className="ps-home-v2-path-card ps-home-v2-driver-card">
            <div className="ps-home-v2-card-icon">🚗</div>
            <div className="ps-home-v2-card-label">DRIVER</div>
            <h3>Parking that works for you.</h3>
            <p>Find available parking near where you're going, reserve your spot, and arrive knowing where you'll park.</p>
            <button onClick={onDriverClick}>Find Parking →</button>
          </article>
        </div>
      </section>

      {/* Section 3 — How MyParkShare Works */}
      <section className="ps-home-v2-section ps-home-v2-how">
        <div className="ps-home-v2-section-heading">
          <div className="ps-home-v2-eyebrow">HOW MYPARKSHARE WORKS</div>
          <h2>Simple on both sides.</h2>
        </div>
        <div className="ps-home-v2-how-mascot" aria-hidden="true">
          <ResponsiveMascot
            family="william-parker-v2"
            name="ParkShare_William_Parker_05_Driver_Host_Welcome"
            decorative
            sizes="(max-width: 600px) 64vw, 290px"
          />
        </div>
        <div className="ps-home-v2-how-grid">
          <article>
            <div className="ps-home-v2-how-title"><span>🏠</span><strong>For Hosts</strong></div>
            <div className="ps-home-v2-steps">
              <div><b>1</b><strong>List</strong><p>Add your driveway or available parking space to MyParkShare.</p></div>
              <div><b>2</b><strong>Set</strong><p>Choose your availability, booking options and prices.</p></div>
              <div><b>3</b><strong>Earn</strong><p>Get paid when Drivers book your space.</p></div>
            </div>
          </article>
          <article>
            <div className="ps-home-v2-how-title"><span>🚗</span><strong>For Drivers</strong></div>
            <div className="ps-home-v2-steps">
              <div><b>1</b><strong>Search</strong><p>Enter where you're going and find available parking nearby.</p></div>
              <div><b>2</b><strong>Book</strong><p>Choose the space that works for you and reserve it.</p></div>
              <div><b>3</b><strong>Park</strong><p>Follow your booking details, pull in, and you're good to go.</p></div>
            </div>
          </article>
        </div>
      </section>

      {/* Section 4 — Trust & Safety */}
      <section className="ps-home-v2-trust">
        <div className="ps-home-v2-trust-copy">
          <div className="ps-home-v2-eyebrow">TRUST &amp; SAFETY</div>
          <h2>Parking should feel simple. And it should feel secure.</h2>
          <p>MyParkShare is building a community where Drivers and Hosts can connect with confidence, with clear booking details, secure payments, and tools that help both sides stay in control.</p>
          <button onClick={onTrustClick}>Explore Trust &amp; Safety →</button>
        </div>
        <div className="ps-home-v2-trust-grid">
          <div><span>🎛️</span><strong>Host Control</strong><p>Hosts choose when their space is available and which hourly, daily, weekly or monthly prices to offer.</p></div>
          <div><span>🔒</span><strong>Secure Payments</strong><p>Payments are handled securely through MyParkShare.</p></div>
          <div><span>📋</span><strong>Clear Booking Details</strong><p>Drivers know where they're parking and Hosts know when to expect them.</p></div>
          <div><span>⭐</span><strong>Ratings &amp; Reviews</strong><p>Community feedback helps Drivers and Hosts make informed decisions.</p></div>
        </div>
      </section>

      {/* Section 5 — Why MyParkShare */}
      <section className="ps-home-v2-section ps-home-v2-why">
        <div className="ps-home-v2-section-heading">
          <div className="ps-home-v2-eyebrow">WHY MYPARKSHARE?</div>
          <h2>A better way to park. A smarter way to share.</h2>
        </div>
        <div className="ps-home-v2-benefits">
          <article><span>💰</span><h3>Make unused space valuable</h3><p>Turn an available driveway or parking space into an additional source of income.</p></article>
          <article><span>📍</span><h3>More parking options</h3><p>Discover private parking spaces near the places you're going.</p></article>
          <article><span>🤝</span><h3>Built for Drivers and Hosts</h3><p>A simple marketplace designed to make sharing private parking easier for everyone.</p></article>
        </div>
      </section>

      {/* Section 6 — Final conversion */}
      <section className="ps-home-v2-final">
        <div className="ps-home-v2-final-inner">
          <div className="ps-home-v2-eyebrow">YOUR NEXT STEP</div>
          <h2>Ready when you are.</h2>
          <div className="ps-home-v2-final-grid">
            <article>
              <span>🏠</span>
              <h3>I have parking.</h3>
              <p>Turn your available driveway into extra income.</p>
              <button className="ps-home-v2-amber" onClick={onHostClick}>Become a Host →</button>
            </article>
            <article>
              <span>🚗</span>
              <h3>I need parking.</h3>
              <p>Find a convenient spot near where you're going.</p>
              <button className="ps-home-v2-primary" onClick={onDriverClick}>Find Parking →</button>
            </article>
          </div>
        </div>
      </section>

      {/* Section 7 — Footer */}
      </main>
      <HomeFooter
        hostFirst
        onLegalClick={onLegalClick}
        onContactClick={onContactClick}
        onTrustClick={onTrustClick}
        onAboutClick={onAboutClick}
        onHelpClick={onHelpClick}
        onHostClick={onHostClick}
        onDriverClick={onDriverClick}
      />
    </div>
  );
}

// ─── Legal & Policies — Terms of Service, Privacy Policy, Payment Processing
// Agreement, and Disclaimer of Liability, all on one page. Uses the same
// Header/Footer as the rest of the app so it reads as part of the site,
// not a bolted-on document. Reached via the footer's "Legal & T/C" button.
// ─────────────────────────────────────────────────────────────────────────────
function LegalDoc({ eyebrow, title, accent, updated, children }) {
  return (
    <section style={{ marginBottom: 56 }}>
      <div style={{ color: "#8A6100", fontWeight: 700, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 10 }}>{eyebrow}</div>
      <div style={{ display: "inline-block", background: C.amber, color: C.navy, border: "2px solid " + C.navy, boxShadow: "0 0 0 2px " + C.white, borderRadius: 10, padding: "8px 18px", marginBottom: 4 }}>
        <h1 style={{ fontFamily: "'Poppins', sans-serif", color: C.navy, fontSize: 24, margin: 0, lineHeight: 1.2 }}>{title} <span style={{ color: C.navy }}>{accent}</span></h1>
      </div>
      <p style={{ color: C.muted, fontSize: 12.5, margin: "10px 0 20px" }}>Last updated: {updated}</p>
      {children}
      <a href="#legal-documents" style={{ display: "inline-block", color: C.moss, textDecoration: "underline", fontWeight: 700, fontSize: 12.5, marginTop: 16 }}>
        Back to Legal documents ↑
      </a>
    </section>
  );
}

function LegalH2({ children }) {
  return <h2 style={{ color: C.navy, fontSize: 16, margin: "24px 0 8px", fontFamily: "'Poppins', sans-serif" }}>{children}</h2>;
}
function LegalP({ children }) {
  return <p style={{ fontSize: 13.5, lineHeight: 1.7, color: "#333", margin: "0 0 10px" }}>{children}</p>;
}
function LegalUl({ items }) {
  return (
    <ul style={{ fontSize: 13.5, lineHeight: 1.7, color: "#333", margin: "0 0 10px", paddingLeft: 20 }}>
      {items.map((it, i) => <li key={i} style={{ marginBottom: 4 }}>{it}</li>)}
    </ul>
  );
}
function LegalLink({ href, children }) {
  return <a href={href} style={{ color: C.moss, textDecoration: "underline" }}>{children}</a>;
}
function LegalCallout({ children }) {
  return <div style={{ background: C.mossLight, borderLeft: "3px solid " + C.moss, padding: "10px 14px", borderRadius: 6, fontSize: 13, color: C.navy, margin: "10px 0" }}>{children}</div>;
}

function LegalPage({ section = "terms", onLegalClick, tab, onTabChange, onLogoClick, user, onShowAuth, onSignOut, onContactClick, onTrustClick, onAboutClick, onHelpClick, onHostClick, onDriverClick }) {
  if (LEGAL_POLICY_PREVIEW) return (
    <div style={{minHeight:'100vh',background:C.warmWhite}}>
      <Header tab={tab} onTabChange={onTabChange} onLogoClick={onLogoClick} user={user} onShowAuth={onShowAuth} onSignOut={onSignOut}
        onHostClick={onHostClick} onAboutClick={onAboutClick} onTrustClick={onTrustClick} onHelpClick={onHelpClick}/>
      <main id="main-content" tabIndex={-1}><React.Suspense fallback={<p role="status" style={{padding:24}}>Loading policy…</p>}><LegalPolicyPage kind={section} onNavigate={onLegalClick}/></React.Suspense></main>
      <HomeFooter onLegalClick={onLegalClick} onContactClick={onContactClick} onTrustClick={onTrustClick} onAboutClick={onAboutClick} onHelpClick={onHelpClick} onHostClick={onHostClick} onDriverClick={onDriverClick}/>
    </div>
  );
  const activeSection = ["terms", "privacy", "payments", "liability", "cancellations"].includes(section) ? section : "terms";
  const UPDATED = "August 22, 2026";
  const nav = [
    ["terms", "Terms of Service"],
    ["privacy", "Privacy Policy"],
    ["payments", "Payment Processing"],
    ["liability", "Liability Disclaimer"],
  ];
  return (
    <div style={{ minHeight: "100vh", background: C.warmWhite }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&display=swap');`}</style>
      <Header
        tab={tab}
        onTabChange={onTabChange}
        onLogoClick={onLogoClick}
        user={user}
        onShowAuth={onShowAuth}
        onSignOut={onSignOut}
        onHostClick={onHostClick}
        onAboutClick={onAboutClick}
        onTrustClick={onTrustClick}
        onHelpClick={onHelpClick}
      />
      <main id="main-content" tabIndex={-1}>

      <div style={{ maxWidth: 720, margin: "0 auto", padding: "28px 20px 60px", fontFamily: "'Poppins', sans-serif" }}>
        <div id="legal-documents" style={{ background: C.white, border: "2px solid " + C.navy, boxShadow: "0 0 0 2px " + C.white + ", 0 2px 10px rgba(28,43,57,0.08)", borderRadius: 14, padding: "18px 20px", marginBottom: 32, scrollMarginTop: 90 }}>
          <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em", color: C.muted, fontWeight: 700, marginBottom: 10 }}>Legal documents</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {nav.map(([id, label]) => (
              <a key={id} href={getRouteForState("legal", "Browse", id).path} aria-current={activeSection === id ? "page" : undefined} style={{ color: C.navy, textDecoration: "none", fontWeight: 600, fontSize: 14, display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ width: 7, height: 7, borderRadius: "50%", background: C.hazard, flexShrink: 0 }} />
                {label}
              </a>
            ))}
          </div>
        </div>

        {activeSection === "cancellations" && <LegalDoc eyebrow="Booking policy" title="Cancellations and" accent="Refunds" updated={UPDATED}>
          <LegalP>For new scheduled bookings lasting seven days (168 hours) or longer, Drivers must cancel at least 24 hours before arrival for a full automatic refund, including the service fee. Shorter scheduled bookings require at least one hour of notice. Later cancellations require MyParkShare support review. Each reservation keeps the cancellation terms accepted at checkout, including after an extension. Book Now reservations require support review after payment.</LegalP>
          <LegalP>For other cancellation and refund questions, contact <LegalLink href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</LegalLink>. The policy accepted for your booking and any applicable statutory rights continue to apply.</LegalP>
        </LegalDoc>}
        {activeSection === "terms" && (<div id="terms" style={{ scrollMarginTop: 90 }}>
          <LegalDoc eyebrow="Legal document 1 of 4" title="Terms of" accent="Service" updated={UPDATED}>
            <LegalH2>1. Agreement to Terms</LegalH2>
            <LegalP>MyParkShare is a product developed and operated by ESKA Technologies Inc. ("ESKA Technologies," "we," "us," or "our"). These Terms of Service ("Terms") govern your access to and use of the MyParkShare website, mobile application, and related services (collectively, the "Platform"). By creating an account, browsing listings, booking a parking space, or listing your driveway, you agree to be bound by these Terms.</LegalP>
            <LegalP>If you do not agree to these Terms, do not use the Platform.</LegalP>

            <LegalH2>2. What MyParkShare Is</LegalH2>
            <LegalP>MyParkShare is a marketplace that connects individuals who own or control private driveways and parking spaces ("Hosts") with individuals seeking to book parking ("Drivers"). MyParkShare does not own, operate, inspect, or manage any parking space listed on the Platform. MyParkShare is not a party to the parking arrangement formed between a Host and a Driver — we merely provide the platform, booking tools, and payment facilitation.</LegalP>

            <LegalH2>3. Eligibility and Accounts</LegalH2>
            <LegalUl items={[
              "You must be at least 18 years old (or the age of majority in your jurisdiction) to create an account.",
              "You agree to provide accurate, current, and complete information when registering, and to keep it updated.",
              "You are responsible for maintaining the confidentiality of your account credentials and for all activity under your account.",
              "We may suspend or terminate accounts that violate these Terms, provide false information, or engage in fraudulent or harmful conduct.",
            ]} />

            <LegalH2>4. Host Responsibilities</LegalH2>
            <LegalP>If you list a driveway or parking space as a Host, you represent and warrant that:</LegalP>
            <LegalUl items={[
              "You own the property or have express legal authority (e.g., as a tenant, with landlord permission) to offer the space for parking.",
              "The listing accurately describes the space, its dimensions, access restrictions, availability windows, and features.",
              "You will honor confirmed bookings and provide the access described in your listing in a timely manner.",
              "You are responsible for ensuring the space is reasonably safe and free of hazards you are aware of.",
              "You are solely responsible for any tax obligations, permits, HOA/condo restrictions, insurance requirements, or municipal bylaws applicable to renting out your driveway.",
            ]} />

            <LegalH2>5. Driver Responsibilities</LegalH2>
            <LegalUl items={[
              "You will park only in the exact space you booked, for the exact time window booked, and will vacate promptly at the end of your booking.",
              "You assume full responsibility for your vehicle while it is parked at a Host's location, including risk of damage, theft, or towing resulting from your own actions or violation of the Host's posted instructions.",
              "You will not cause damage to the Host's property, and you agree to reimburse the Host for any damage you cause.",
              "Failure to vacate on time may result in additional charges, towing at your expense, or account suspension.",
            ]} />

            <LegalH2>6. Bookings, Payments, and Fees</LegalH2>
            <LegalP>All bookings are paid for through the Platform via our third-party payment processor (Stripe). See the <LegalLink href="#payments">Payment Processing Agreement</LegalLink> for details. MyParkShare charges a service fee on each booking, shown at checkout. Prices are set by Hosts, subject to any platform minimums or maximums we may establish. Payouts to Hosts are issued after a completed booking, subject to processing times determined by our payment processor.</LegalP>

            <LegalH2>7. Cancellations and Refunds</LegalH2>
            <LegalP>For new scheduled bookings lasting seven days (168 hours) or longer, Drivers must cancel at least 24 hours before arrival for a full automatic refund, including the service fee. Shorter scheduled bookings require at least one hour of notice. Later cancellations require MyParkShare support review. Each reservation keeps the cancellation terms accepted at checkout, including after an extension. Book Now reservations require support review after payment.</LegalP>
            <LegalP>Drivers may cancel a booking in accordance with the cancellation window shown at the time of booking. Refund eligibility depends on how close to the booking start time the cancellation occurs. Hosts who cancel a confirmed booking without cause may be subject to penalties, including reduced visibility on the Platform or account suspension. MyParkShare reserves the right to issue refunds or credits at its discretion in cases of Platform error, fraud, or unresolved disputes.</LegalP>

            <LegalH2>8. Reviews</LegalH2>
            <LegalP>Reviews must be honest, based on an actual completed booking, and must not contain harassment, discriminatory content, or false statements. We reserve the right to remove reviews that violate this policy.</LegalP>

            <LegalH2>9. Prohibited Conduct</LegalH2>
            <LegalP>You agree not to:</LegalP>
            <LegalUl items={[
              "List a space you do not have the right to offer.",
              "Provide false information about a listing, vehicle, or identity.",
              "Use the Platform for any unlawful purpose.",
              "Circumvent MyParkShare's payment system to avoid fees (e.g., arranging payment directly with a Host or Driver outside the Platform for a booking initiated on MyParkShare).",
              "Harass, threaten, or discriminate against other users.",
              "Interfere with the security or proper functioning of the Platform.",
            ]} />

            <LegalH2>10. Limitation of Liability</LegalH2>
            <LegalP>To the maximum extent permitted by law, MyParkShare shall not be liable for any indirect, incidental, special, consequential, or punitive damages arising from your use of the Platform. See the <LegalLink href="#liability">Disclaimer of Liability</LegalLink> for full details.</LegalP>
            <LegalP>MyParkShare's total aggregate liability to you for any claim arising from these Terms or your use of the Platform shall not exceed the greater of (a) the amount of fees you paid to MyParkShare in the twelve (12) months preceding the claim, or (b) CAD $100.</LegalP>

            <LegalH2>11. Disclaimer of Warranties</LegalH2>
            <LegalP>The Platform is provided "as is" and "as available" without warranties of any kind, express or implied, including but not limited to warranties of merchantability, fitness for a particular purpose, and non-infringement. We do not guarantee that listings are accurate, that the Platform will be uninterrupted or error-free, or that any particular parking space will be available.</LegalP>

            <LegalH2>12. Indemnification</LegalH2>
            <LegalP>You agree to indemnify and hold harmless MyParkShare and its officers, employees, and agents from any claims, damages, losses, liabilities, and expenses (including legal fees) arising from your use of the Platform, your violation of these Terms, or your violation of any rights of a third party.</LegalP>

            <LegalH2>13. Dispute Resolution</LegalH2>
            <LegalP>Disputes between a Host and a Driver regarding a specific booking should first be addressed directly between the parties using the Platform's messaging feature. MyParkShare may, but is not obligated to, assist in resolving disputes.</LegalP>
            <LegalP>Any dispute between you and MyParkShare arising from these Terms shall be resolved through binding arbitration in Ontario, Canada, except where prohibited by law. You waive any right to participate in a class action.</LegalP>

            <LegalH2>14. Modifications to the Platform and Terms</LegalH2>
            <LegalP>We may modify, suspend, or discontinue any part of the Platform at any time. We may update these Terms from time to time; continued use of the Platform after changes take effect constitutes acceptance of the revised Terms.</LegalP>

            <LegalH2>15. Governing Law</LegalH2>
            <LegalP>These Terms are governed by the laws of Ontario, Canada, without regard to conflict of law principles.</LegalP>

            <LegalH2>16. Contact</LegalH2>
            <LegalP>Questions about these Terms: <LegalLink href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</LegalLink></LegalP>
          </LegalDoc>
        </div>)}

        {activeSection === "privacy" && (<div id="privacy" style={{ scrollMarginTop: 90 }}>
          <LegalDoc eyebrow="Legal document 2 of 4" title="Privacy" accent="Policy" updated={UPDATED}>
            <LegalP>This Privacy Policy explains how ESKA Technologies Inc., the developer and operator of MyParkShare ("we," "us," or "our"), collects, uses, shares, and protects your personal information when you use the MyParkShare website and mobile application (the "Platform").</LegalP>

            <LegalH2>1. Information We Collect</LegalH2>
            <LegalP><strong>Information you provide:</strong> account details, listing info (Hosts), booking info (Drivers), payment info (processed by Stripe), messages, reviews, and support requests.</LegalP>
            <LegalP><strong>Information collected automatically:</strong> location data (with your permission), usage data, and cookies.</LegalP>
            <LegalP><strong>From third parties:</strong> authentication data (Supabase), address/geocoding data (Google Maps / OpenStreetMap), and transaction metadata (Stripe).</LegalP>

            <LegalH2>2. How We Use Your Information</LegalH2>
            <LegalUl items={[
              "Create and manage your account, display listings, and process bookings.",
              "Facilitate payments and payouts.",
              "Enable Host–Driver communication and send booking notifications.",
              "Verify Host identity and property ownership.",
              "Detect and prevent fraud and abuse.",
              "Improve the Platform and comply with legal obligations.",
            ]} />
            <LegalCallout>We do not sell your personal information to third parties.</LegalCallout>

            <LegalH2>3. How We Share Your Information</LegalH2>
            <LegalP><strong>Public listings:</strong> driveway photos, listing titles, street addresses and map locations are visible to people browsing MyParkShare before booking.</LegalP>
            <LegalP><strong>Between Hosts and Drivers:</strong> limited information needed to fulfil a reservation—including name, access instructions, messages, and the vehicle details and license plate selected for that booking—is shared to facilitate the booking.</LegalP>
            <LegalP><strong>Service providers:</strong> Stripe (payments), Supabase (authentication/database), Vercel (hosting), Google Maps / OpenStreetMap (mapping).</LegalP>
            <LegalP><strong>Legal requirements:</strong> we may disclose information if required by law or to protect rights, property, or safety.</LegalP>

            <LegalH2>4. Payment Information</LegalH2>
            <LegalP>All payment card information is collected and processed directly by <strong>Stripe</strong>. MyParkShare does not store your full card number, expiry date, or CVV.</LegalP>

            <LegalH2>5. Data Retention</LegalH2>
            <LegalP>We retain your information for as long as your account is active or as needed to provide services and comply with legal obligations. You may request deletion at any time.</LegalP>

            <LegalH2>6. Data Security</LegalH2>
            <LegalP>We use encrypted data transmission (HTTPS) and secure authentication practices. No system is completely secure, and we cannot guarantee absolute security.</LegalP>

            <LegalH2>7. Your Rights and Choices</LegalH2>
            <LegalP>You may have the right to access, correct, or delete your personal information, and to withdraw consent for location tracking. Contact <LegalLink href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</LegalLink> to exercise these rights.</LegalP>

            <LegalH2>8. Account Deletion</LegalH2>
            <LegalP>Request account deletion via <LegalLink href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</LegalLink>. We will delete or anonymize your information within 90 days, except where retention is legally required.</LegalP>

            <LegalH2>9. Children's Privacy</LegalH2>
            <LegalP>The Platform is not intended for anyone under 18. We do not knowingly collect information from children. If we learn that we have collected information from a child under 18, we will delete it.</LegalP>

            <LegalH2>10. International Users</LegalH2>
            <LegalP>MyParkShare is operated from Canada. Your information may be transferred to and processed in Canada or other jurisdictions where our service providers operate.</LegalP>

            <LegalH2>11. Changes to This Policy</LegalH2>
            <LegalP>We may update this Privacy Policy from time to time. Material changes will be reflected with a new "Last updated" date.</LegalP>

            <LegalH2>12. Contact Us</LegalH2>
            <LegalP>ESKA Technologies Inc.<br />Developer and operator of MyParkShare<br />Vaughan, Ontario<br /><LegalLink href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</LegalLink></LegalP>
          </LegalDoc>
        </div>)}

        {activeSection === "payments" && (<div id="payments" style={{ scrollMarginTop: 90 }}>
          <LegalDoc eyebrow="Legal document 3 of 4" title="Payment Processing" accent="Agreement" updated={UPDATED}>
            <LegalP>This Agreement explains how payments, fees, and payouts work on the MyParkShare Platform, and forms part of the MyParkShare <LegalLink href="#terms">Terms of Service</LegalLink>. By making a booking or listing a driveway on MyParkShare, you agree to this Agreement.</LegalP>

            <LegalH2>1. Payment Processor</LegalH2>
            <LegalP>MyParkShare uses <strong>Stripe, Inc.</strong> ("Stripe") to process all payments on the Platform. MyParkShare is not a bank, and does not directly hold, transmit, or store your payment card details. All card data is collected and processed by Stripe in accordance with PCI-DSS security standards.</LegalP>
            <LegalP>By using MyParkShare's payment features, you also agree to Stripe's <LegalLink href="https://stripe.com/connect-account/legal">Connected Account Agreement</LegalLink> and <LegalLink href="https://stripe.com/legal">Terms of Service</LegalLink>, as applicable.</LegalP>

            <LegalH2>2. How Charges Work (Drivers)</LegalH2>
            <LegalP>Your parking subtotal is calculated for your selected arrival and departure using the Host's enabled hourly, daily, weekly and monthly prices. Your total includes that subtotal plus the service fee, and is charged in full via Stripe Checkout at booking confirmation. You'll receive a receipt via email. All charges are in CAD unless otherwise indicated.</LegalP>

            <LegalH2>3. Service Fees</LegalH2>
            <LegalP>MyParkShare charges an applicable service fee on each booking. The fee is disclosed before you confirm payment and is included in the total shown at checkout. Service fees are non-refundable except where a booking is cancelled or refunded per Section 5.</LegalP>

            <LegalH2>4. Payouts to Hosts</LegalH2>
            <LegalP>Hosts receive payouts for completed bookings, less the applicable MyParkShare service fee, via Stripe. Hosts must complete Stripe's identity verification and connected account onboarding process before they can receive payouts. Payout timing follows Stripe's standard payout schedule and may vary based on your bank, region, and account verification status. MyParkShare is not responsible for delays in payout caused by Stripe, your financial institution, or incomplete/inaccurate account information you provide.</LegalP>

            <LegalH2>5. Cancellations, Refunds, and Disputes</LegalH2>
            <LegalP>Refund eligibility for cancelled bookings is governed by the cancellation policy shown at the time of booking. Approved refunds are issued to the original payment method via Stripe and may take several business days to appear, depending on your bank. If a Driver disputes a charge directly with their bank or card issuer ("chargeback"), MyParkShare and/or the Host may provide booking records to Stripe to contest the dispute. Hosts may have payouts withheld or reversed if a chargeback is upheld against a related booking. MyParkShare reserves the right to investigate suspected fraudulent bookings and to withhold or reverse payouts pending investigation.</LegalP>

            <LegalH2>6. Taxes</LegalH2>
            <LegalP>Hosts are solely responsible for determining and remitting any taxes owed on income earned through MyParkShare, including but not limited to income tax, HST/GST, or other applicable sales taxes. MyParkShare does not provide tax advice. Hosts should consult a tax professional regarding their obligations. Where required by law, MyParkShare or Stripe may issue tax reporting documents (e.g., 1099-K in the U.S., or equivalent) to Hosts who meet applicable reporting thresholds.</LegalP>

            <LegalH2>7. Currency and Exchange Rates</LegalH2>
            <LegalP>All prices on the Platform are listed in CAD. If your payment method is denominated in a different currency, your card issuer may apply currency conversion fees; MyParkShare is not responsible for such fees.</LegalP>

            <LegalH2>8. Failed or Declined Payments</LegalH2>
            <LegalP>If a payment fails or is declined, your booking will not be confirmed until a successful payment is completed. MyParkShare is not liable for any parking space becoming unavailable while you attempt to complete payment.</LegalP>

            <LegalH2>9. Security</LegalH2>
            <LegalP>Stripe employs industry-standard encryption and fraud-detection tools. Neither MyParkShare nor Stripe can guarantee absolute security of any data transmission over the internet.</LegalP>

            <LegalH2>10. Changes to Fees</LegalH2>
            <LegalP>MyParkShare may change its service fee structure at any time. Any fee changes will be reflected at checkout before you confirm a new booking and will not retroactively apply to bookings already completed.</LegalP>

            <LegalH2>11. Limitation of Liability</LegalH2>
            <LegalP>MyParkShare's liability with respect to payment processing is limited as set out in the <LegalLink href="#terms">Terms of Service</LegalLink> and <LegalLink href="#liability">Liability Disclaimer</LegalLink>. MyParkShare is not liable for errors, delays, or failures caused by Stripe, banking networks, or other third-party financial infrastructure outside our control.</LegalP>

            <LegalH2>12. Contact</LegalH2>
            <LegalP>Payment-related questions can be directed to <LegalLink href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</LegalLink>.</LegalP>
          </LegalDoc>
        </div>)}

        {activeSection === "liability" && (<div id="liability" style={{ scrollMarginTop: 90 }}>
          <LegalDoc eyebrow="Legal document 4 of 4" title="Disclaimer of" accent="Liability" updated={UPDATED}>
            <LegalP>This Disclaimer of Liability supplements the MyParkShare <LegalLink href="#terms">Terms of Service</LegalLink> and applies to all use of the MyParkShare Platform. By using MyParkShare, you acknowledge and agree to the following.</LegalP>

            <LegalH2>1. MyParkShare Is a Marketplace, Not a Party to Bookings</LegalH2>
            <LegalP>MyParkShare is a technology platform that connects driveway owners ("Hosts") with drivers seeking parking ("Drivers"). MyParkShare does not own, inspect, maintain, or control any parking space listed on the Platform, and is not a party to the parking arrangement formed between a Host and a Driver.</LegalP>

            <LegalH2>2. Driver Assumption of Risk</LegalH2>
            <LegalP>By booking and parking a vehicle through MyParkShare, the Driver assumes full responsibility for their vehicle while it is parked at a Host's location. This includes, without limitation:</LegalP>
            <LegalUl items={[
              "Any damage to the Driver's vehicle, however caused, while parked at the Host's property.",
              "Any damage the Driver's vehicle causes to the Host's property or to other property or vehicles.",
              "Any towing, impound, ticketing, or storage costs incurred as a result of the booking, improper parking, overstaying the booked time, or violation of a Host's posted instructions.",
              "Any theft or vandalism affecting the Driver's vehicle or its contents while parked.",
            ]} />
            <LegalP>MyParkShare and the Host are not liable for any of the above.</LegalP>

            <LegalH2>3. Host Responsibility for Property</LegalH2>
            <LegalP>Hosts are solely responsible for:</LegalP>
            <LegalUl items={[
              "Accurately describing their space, access instructions, and any restrictions.",
              "Ensuring they have the legal right (as owner, tenant with permission, etc.) to offer the space for rent.",
              "Any hazards, defects, or conditions on their property, except as caused by a Driver's negligence or misconduct.",
              "Compliance with any applicable municipal bylaws, HOA/condo rules, insurance requirements, or lease terms related to renting out their driveway.",
            ]} />
            <LegalP>MyParkShare does not inspect or certify the safety or legality of any listed space.</LegalP>

            <LegalH2>4. No Warranty on Listings</LegalH2>
            <LegalP>MyParkShare does not guarantee the accuracy of any listing, including photos, described dimensions, features, or availability. Drivers are encouraged to review listing details, photos, and reviews carefully, and to communicate with the Host before booking if they have questions.</LegalP>

            <LegalH2>5. Limitation of Liability</LegalH2>
            <LegalP>To the maximum extent permitted by applicable law, MyParkShare, its officers, employees, contractors, and agents shall not be liable for:</LegalP>
            <LegalUl items={[
              "Any indirect, incidental, special, consequential, exemplary, or punitive damages;",
              "Any loss of use, data, profits, or goodwill;",
              "Any dispute, loss, damage, theft, towing fee, fine, personal injury, or property damage arising from or related to a booking, a Host, or a Driver,",
            ]} />
            <LegalP>whether based in contract, tort (including negligence), strict liability, or any other legal theory, even if MyParkShare has been advised of the possibility of such damages.</LegalP>
            <LegalP>Where liability cannot be fully excluded under applicable law, MyParkShare's total aggregate liability shall not exceed the greater of (a) the fees paid by the affected user to MyParkShare in the twelve (12) months preceding the event giving rise to the claim, or (b) CAD $100.</LegalP>

            <LegalH2>6. Personal Injury</LegalH2>
            <LegalP>MyParkShare's platform is limited to facilitating vehicle parking arrangements. Any personal injury occurring on a Host's property is a matter between the Host and the injured party, subject to applicable premises liability law in the relevant jurisdiction. MyParkShare assumes no liability for personal injury occurring during a booking.</LegalP>

            <LegalH2>7. Indemnification</LegalH2>
            <LegalP>Users agree to indemnify and hold MyParkShare harmless from any claims, losses, or damages, including reasonable legal fees, arising out of their use of the Platform, their breach of these terms, or their interactions with other users, to the fullest extent permitted by law.</LegalP>

            <LegalH2>8. Acknowledgment</LegalH2>
            <LegalP>By creating an account, listing a space, or booking a parking spot, you confirm that you have read, understood, and agree to this Disclaimer of Liability, and that all risk of damage, loss, towing, or injury connected to a booking is your responsibility as described above.</LegalP>

            <LegalH2>9. Contact</LegalH2>
            <LegalP>Questions about this Disclaimer can be directed to <LegalLink href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</LegalLink>.</LegalP>
          </LegalDoc>
        </div>)}
      </div>

      </main>
      <HomeFooter onLegalClick={onLegalClick} onContactClick={onContactClick} onTrustClick={onTrustClick} onAboutClick={onAboutClick} onHelpClick={onHelpClick} onHostClick={onHostClick} onDriverClick={onDriverClick} />
    </div>
  );
}

// ─── Contact Us — same Header/Footer, color scheme, and card layout as the
// Legal page, with a simple form. Reached via the footer's "Contact Us"
// button. Form has no backend wired up yet — see the TODO on handleSubmit.
// ─────────────────────────────────────────────────────────────────────────────
function ContactField({ label, name, value, onChange, type = "text", textarea, options, error, disabled, required = false }) {
  const fieldId = useId();
  const errorId = `${fieldId}-error`;
  const accessibility = {id: fieldId, required, "aria-invalid": Boolean(error), "aria-describedby": error ? errorId : undefined};
  const fieldStyle = {
    width: "100%", padding: "10px 12px", borderRadius: 8, fontSize: 14,
    border: "2px solid " + (error ? C.red : C.concrete), fontFamily: "'Poppins', sans-serif",
    color: C.navy, background: C.white, outline: "none", boxSizing: "border-box",
  };
  return (
    <div style={{ marginBottom: 16 }}>
      <label htmlFor={fieldId} style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: C.navy, marginBottom: 6 }}>{label}</label>
      {options ? (
        <select {...accessibility} name={name} value={value} onChange={onChange} disabled={disabled} style={fieldStyle}>
          <option value="">Select a topic</option>
          {options.map(option => <option key={option} value={option}>{option}</option>)}
        </select>
      ) : textarea ? (
        <textarea {...accessibility} name={name} value={value} onChange={onChange} disabled={disabled} rows={5} style={{ ...fieldStyle, resize: "vertical" }} />
      ) : (
        <input {...accessibility} type={type} name={name} value={value} onChange={onChange} disabled={disabled} style={fieldStyle} />
      )}
      {error && <div id={errorId} className="ps-form-field-error">{error}</div>}
    </div>
  );
}

// ─── Trust & Safety — full policy-style page covering the community
// standards, listing accuracy, payments, reviews, respect, privacy, and
// pre-trip checklists for both Hosts and Drivers. Same pill-nav + section
// pattern as the About page, closing with the same Find Parking / Become a
// Host CTA pair used elsewhere.
// ─────────────────────────────────────────────────────────────────────────────
const TRUST_SECTIONS = [
  { id: "community", icon: "🤝", title: "Community" },
  { id: "listings", icon: "📋", title: "Listings" },
  { id: "payments", icon: "🔒", title: "Payments" },
  { id: "reviews", icon: "⭐", title: "Reviews" },
  { id: "standards", icon: "🏡", title: "Respect" },
  { id: "privacy", icon: "🛡️", title: "Privacy" },
  { id: "drivers", icon: "🚗", title: "Before You Park" },
  { id: "hosts", icon: "🏠", title: "Before You Host" },
  { id: "support", icon: "💬", title: "Support" },
];

function TrustPage({ tab, onTabChange, onLogoClick, user, onShowAuth, onSignOut, onLegalClick, onContactClick, onAboutClick, onHostClick, onDriverClick, onHelpClick }) {
  const scrollTo = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const P = ({ children }) => <p>{children}</p>;

  const safetyCards = [
    ["📋", "Clear listings", "Hosts should provide accurate photos, parking details, availability, restrictions and instructions so Drivers can understand the space before reserving."],
    ["💬", "Clear communication", "Hosts and Drivers should use MyParkShare communication tools respectfully and share information relevant to the reservation."],
    ["🔒", "Platform payments", "Eligible payments should be completed through MyParkShare's checkout experience rather than arranged separately."],
    ["⭐", "Community feedback", "Ratings and reviews can help people make more informed decisions as the MyParkShare community grows."],
  ];

  const driverItems = [
    ["Arrive during your confirmed reservation period", "Do not arrive before your reservation begins unless the Host has agreed through MyParkShare."],
    ["Follow the Host's parking instructions", "Review the location, photographs, listing details and instructions before you leave."],
    ["Park only in the reserved space", "Keep neighbouring driveways, garages, sidewalks, doors and access points clear."],
    ["Respect private property", "Use only the parking area included with your reservation."],
    ["Follow applicable parking restrictions", "Observe posted restrictions and lawful property instructions."],
    ["Leave when the reservation ends", "If you need more time, use MyParkShare extension options when available."],
  ];

  const hostItems = [
    ["Keep your listing accurate", "Use current photos and describe access, restrictions and important details accurately."],
    ["Provide clear parking instructions", "Help Drivers understand exactly where to enter and where to park."],
    ["Keep the reserved space available", "The parking space should be accessible during the confirmed reservation period."],
    ["Disclose meaningful restrictions", "Share vehicle-size limits, gates, access hours or other important conditions before booking."],
    ["Keep access points reasonably clear", "Where practical, ensure the Driver can reach and leave the reserved space as described."],
    ["Communicate respectfully", "Use MyParkShare communication tools for reservation-related information and assistance."],
  ];

  return (
    <div className="ps-trust-page" style={{ minHeight: "100vh", background: C.warmWhite }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&display=swap');`}</style>
      <Header tab={tab} onTabChange={onTabChange} onLogoClick={onLogoClick} user={user} onShowAuth={onShowAuth} onSignOut={onSignOut} onHostClick={onHostClick} onAboutClick={onAboutClick} onTrustClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} onHelpClick={onHelpClick} />
      <main id="main-content" tabIndex={-1}>

      <section id="trust" className="ps-trust-v2-hero">
        <div className="ps-trust-v2-hero-copy">
          <div className="ps-trust-v2-eyebrow">TRUST &amp; SAFETY</div>
          <h1>Park with confidence. <span>Host with confidence.</span></h1>
          <P>MyParkShare is built around clear information, responsible behaviour and mutual respect between Hosts and Drivers.</P>
          <P>Trust works best when everyone knows what to expect before a reservation begins.</P>
          <div className="ps-trust-v2-hero-actions">
            <button className="ps-trust-v2-primary" onClick={onDriverClick}>Find Parking →</button>
            <button className="ps-trust-v2-secondary" onClick={onHostClick}>Become a Host →</button>
          </div>
        </div>
        <div className="ps-trust-v2-hero-visual">
          <ResponsiveMascot
            family="william-parker-v2"
            name="ParkShare_William_Parker_11_Sharing_Friendly_Handshake"
            alt="William and Parker representing MyParkShare Trust and Safety"
            className="ps-trust-v2-parker-card ps-mascot-trust-hero"
            hero
            sizes="(max-width: 600px) 68vw, 315px"
          />
          <strong>Trust makes sharing space possible.</strong>
          <span>Clear expectations. Responsible parking. Better experiences.</span>
        </div>
      </section>

      <nav className="ps-trust-v2-section-nav" aria-label="Trust and Safety sections">
        {TRUST_SECTIONS.map((s) => <button key={s.id} onClick={() => s.id === "privacy" ? onLegalClick?.("privacy") : scrollTo(s.id)}><span>{s.icon}</span>{s.title}</button>)}
      </nav>

      <div className="ps-trust-v2-content">
        <section id="community" className="ps-trust-v2-intro">
          <div className="ps-trust-v2-eyebrow">A MARKETPLACE BUILT ON CLEAR EXPECTATIONS</div>
          <h2>Safety works better when everyone knows their part.</h2>
          <P>MyParkShare connects people who have private parking space with people looking for somewhere convenient to park. That relationship depends on accurate information, respectful communication and responsible use of the space.</P>
          <div className="ps-trust-v2-principles">
            {safetyCards.map(([icon,title,text], index) => <div id={index === 0 ? "listings" : index === 3 ? "reviews" : undefined} className="ps-trust-v2-card" key={title}><span className="ps-trust-v2-card-icon">{icon}</span><strong>{title}</strong><small>{text}</small></div>)}
          </div>
        </section>

        <section className="ps-trust-v2-two-sides">
          <div className="ps-trust-v2-eyebrow">SAFETY WORKS BOTH WAYS</div>
          <h2>Good Hosts create confident Drivers. Responsible Drivers create confident Hosts.</h2>
          <div className="ps-trust-v2-two-grid">
            <article id="drivers" className="ps-trust-v2-audience ps-trust-v2-driver">
              <div><div className="ps-trust-v2-audience-icon">🚗</div><div className="ps-trust-v2-audience-label">FOR DRIVERS</div><h3>Know where you're going. Respect where you're parking.</h3><P>Before arriving, review your reservation and the Host's parking instructions.</P></div>
              <div className="ps-trust-v2-checklist">{driverItems.map(([title,text]) => <div key={title}><span>✓</span><div><strong>{title}</strong><small>{text}</small></div></div>)}</div>
              <button onClick={onDriverClick}>Explore Driver Parking →</button>
            </article>
            <article id="hosts" className="ps-trust-v2-audience ps-trust-v2-host">
              <div><div className="ps-trust-v2-audience-icon">🏠</div><div className="ps-trust-v2-audience-label">FOR HOSTS</div><h3>Set clear expectations before the Driver arrives.</h3><P>Accurate listings and clear instructions help create smoother reservations.</P></div>
              <div className="ps-trust-v2-checklist">{hostItems.map(([title,text]) => <div key={title}><span>✓</span><div><strong>{title}</strong><small>{text}</small></div></div>)}</div>
              <button onClick={onHostClick}>Explore Hosting →</button>
            </article>
          </div>
        </section>

        <section id="payments" className="ps-trust-v2-dark-section">
          <div className="ps-trust-v2-eyebrow">PAYMENTS &amp; ACCOUNTABILITY</div>
          <h2>Keep reservations and eligible payments on MyParkShare.</h2>
          <div className="ps-trust-v2-dark-grid">
            {[['🔒','Use MyParkShare checkout',"Eligible payments should be completed using MyParkShare's available checkout process."],['🧾','Keep a reservation record','Your MyParkShare reservation details help document the parking space, timing and transaction.'],['💬','Keep communication relevant','Use MyParkShare communication options for reservation information and support when appropriate.'],['⚠️','Report problems promptly',"If something is wrong with a reservation, use MyParkShare's available support process and provide clear details."]].map(([icon,title,text]) => <div key={title}><span>{icon}</span><strong>{title}</strong><small>{text}</small></div>)}
          </div>
        </section>

        <section id="standards" className="ps-trust-v2-standards">
          <div className="ps-trust-v2-eyebrow">COMMUNITY STANDARDS</div>
          <h2>A few simple expectations make a big difference.</h2>
          <div className="ps-trust-v2-standard-grid">
            {[['🤝','Be respectful','Treat Hosts, Drivers, neighbours and property with respect.'],['📍','Be accurate','Provide information that accurately reflects the reservation or parking space.'],['⏱️','Respect time','Use the space only during the confirmed reservation period.'],['🏠','Respect property','Park only where permitted and keep access points clear.'],['💬','Communicate clearly','Share relevant information calmly and respectfully.'],['🛡️','Use good judgment',"If something feels unsafe or significantly different from the listing, don't ignore it."]].map(([icon,title,text]) => <div className="ps-trust-v2-card" key={title}><span className="ps-trust-v2-card-icon">{icon}</span><strong>{title}</strong><small>{text}</small></div>)}
          </div>
        </section>

        <section id="support" className="ps-trust-v2-support">
          <div className="ps-trust-v2-support-copy">
            <div className="ps-trust-v2-eyebrow">WHEN SOMETHING DOESN'T GO AS PLANNED</div>
            <h2>Start with the reservation details. Then get support.</h2>
            <P>Review the listing, parking instructions, reservation time and messages. If you still need assistance, contact MyParkShare through the available support process and include the relevant reservation information and a clear description of what happened.</P>
            <P>For emergencies or situations involving immediate personal safety, contact the appropriate local emergency or public safety service first.</P>
            <button onClick={onContactClick}>Contact MyParkShare →</button>
          </div>
          <div
            className="ps-trust-v2-support-side"
            style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" }}
          >
            <img
              src="/william-v3/web/768px/ParkShare_William_17_Trust_Support-768.webp"
              srcSet="/william-v3/web/480px/ParkShare_William_17_Trust_Support-480.webp 480w, /william-v3/web/768px/ParkShare_William_17_Trust_Support-768.webp 768w, /william-v3/web/1122px/ParkShare_William_17_Trust_Support-1122.webp 1122w"
              sizes="(max-width: 600px) 56vw, 253px"
              alt="William, the MyParkShare Guide, ready to help"
              loading="eager"
              decoding="async"
              style={{
                width: "253px",
                maxWidth: "74.8%",
                height: "auto",
                maxHeight: "270px",
                objectFit: "contain",
                objectPosition: "center bottom",
                display: "block",
                margin: "0 auto 14px"
              }}
            />
            <strong>Need help?</strong>
            <span>Give us the reservation details and tell us what happened.</span>
          </div>
        </section>

        <section className="ps-trust-v2-closing">
          <div className="ps-trust-v2-eyebrow">SHARED SPACE. SHARED RESPONSIBILITY.</div>
          <h2>Good parking starts with good information.</h2>
          <p>Know the space. Know the expectations. Respect the reservation.</p>
          <div className="ps-trust-v2-closing-actions"><button className="ps-trust-v2-primary" onClick={onDriverClick}>Find Parking</button><button className="ps-trust-v2-closing-dark" onClick={onHostClick}>Become a Host</button></div>
          {LEGAL_POLICY_PREVIEW && <p>MyParkShare does not provide insurance or a damage guarantee. Review {LEGAL_POLICY_FINAL_RELEASE ? "the parking policies" : "the proposed parking policies"} and check your own coverage before hosting or parking.</p>}
          <button className="ps-trust-v2-legal-link" onClick={() => onLegalClick?.("terms")}>{LEGAL_POLICY_PREVIEW ? LEGAL_POLICY_FINAL_RELEASE ? "Review MyParkShare policies →" : "Review proposed MyParkShare policies →" : "Review MyParkShare Legal & T/C →"}</button>
          {LEGAL_POLICY_PREVIEW && <div style={{display:"flex",justifyContent:"center",flexWrap:"wrap",gap:"4px 20px"}}>
            <button className="ps-trust-v2-legal-link" onClick={() => onLegalClick?.("cancellations")}>Cancellations and refunds →</button>
            <button className="ps-trust-v2-legal-link" onClick={() => onLegalClick?.("liability")}>Safety and insurance →</button>
          </div>}
        </section>
      </div>

      </main>
      <HomeFooter onLegalClick={onLegalClick} onContactClick={onContactClick} onTrustClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} onAboutClick={onAboutClick} onHelpClick={onHelpClick} onHostClick={onHostClick} onDriverClick={onDriverClick} />
    </div>
  );
}

// ─── About page — the company story, mission, vision, and Parker's role,
// using the same pill-nav pattern as the Trust page for a long, section-
// based read. Closing CTAs route straight into the Driver/Host pages.
// ─────────────────────────────────────────────────────────────────────────────
const ABOUT_SECTIONS = [
  { id: "about", icon: "🅿️", title: "About" },
  { id: "mission", icon: "🎯", title: "Mission" },
  { id: "vision", icon: "🔭", title: "Vision" },
  { id: "hosts", icon: "🏠", title: "Hosts" },
  { id: "drivers", icon: "🚗", title: "Drivers" },
  { id: "parker", icon: "👋", title: "Meet Parker" },
  { id: "canadian", icon: "🇨🇦", title: "Canadian" },
];

function AboutPage({ tab, onTabChange, onLogoClick, user, onShowAuth, onSignOut, onLegalClick, onContactClick, onTrustClick, onHostClick, onDriverClick, onHelpClick }) {
  const scrollTo = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const P = ({ children, style }) => (
    <p style={{ fontSize: 13.5, lineHeight: 1.75, color: "#333", margin: "0 0 12px", ...style }}>{children}</p>
  );
  const sections = [
    { id: "about", icon: "🅿️", title: "About" },
    { id: "mission", icon: "🎯", title: "Mission" },
    { id: "vision", icon: "🔭", title: "Vision" },
    { id: "marketplace", icon: "🤝", title: "Marketplace" },
    { id: "parker", icon: "🧢", title: "William & Parker" },
    { id: "canadian", icon: "🇨🇦", title: "Canadian" },
  ];

  return (
    <div className="ps-about-page" style={{ minHeight: "100vh", background: C.warmWhite }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&display=swap');`}</style>
      <Header tab={tab} onTabChange={onTabChange} onLogoClick={onLogoClick} user={user} onShowAuth={onShowAuth} onSignOut={onSignOut}
        onHostClick={onHostClick} onAboutClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} onTrustClick={onTrustClick} onHelpClick={onHelpClick} />
      <main id="main-content" tabIndex={-1}>

      <section id="about" className="ps-about-hero">
        <div className="ps-about-hero-copy">
          <div className="ps-about-eyebrow">ABOUT MYPARKSHARE</div>
          <h1>There&apos;s space all around us. <span>Let&apos;s put it to better use.</span></h1>
          <p>MyParkShare is Canada&apos;s driveway rental marketplace — connecting Drivers looking for convenient parking with Hosts who have space to share.</p>
          <div className="ps-about-hero-actions">
            <button className="ps-about-hero-primary" onClick={onDriverClick}>Find Parking →</button>
            <button className="ps-about-hero-secondary" onClick={onHostClick}>Become a Host →</button>
          </div>
        </div>
        <div className="ps-about-hero-visual">
          <ResponsiveMascot
            family="william-parker-v2"
            name="ParkShare_William_Parker_26_Back_To_Back"
            alt="William and Parker standing back to back with folded arms"
            className="ps-mascot-about-hero"
            hero
            sizes="(max-width: 600px) 68vw, 300px"
          />
          <strong>For Hosts. For Drivers.</strong>
          <span>For communities.</span>
        </div>
      </section>

      <nav className="ps-about-section-nav">
        {sections.map(s => (
          <button key={s.id} onClick={() => scrollTo(s.id)}>
            <span>{s.icon}</span>{s.title}
          </button>
        ))}
      </nav>

      <div className="ps-about-content">
        <section className="ps-about-intro">
          <P>Every day, parking spaces sit empty while Drivers search for somewhere convenient to park — near work, transit, events, hospitals, restaurants, campuses and neighbourhood destinations.</P>
          <P>At the same time, homeowners and property owners already have parking space that may be unused for hours at a time.</P>
          <P>MyParkShare connects the two.</P>
          <P style={{ fontWeight: 800, color: C.navy, marginBottom: 0 }}>Simple for Hosts. Convenient for Drivers. Better use of the space we already have.</P>
        </section>

        <section id="mission" className="ps-about-mission">
          <div className="ps-about-eyebrow">OUR MISSION</div>
          <h2>Unlock the potential of every parking space.</h2>
          <p>Our mission is to make parking easier by connecting Drivers with homeowners and property owners who have space to share.</p>
          <p>For Hosts, that means creating value from space that might otherwise sit empty.</p>
          <p>For Drivers, it means more choice, greater convenience and the ability to know where they&apos;re going to park before they arrive.</p>
          <p style={{ fontWeight: 800, color: "#fff", marginBottom: 0 }}>MyParkShare brings both sides together in one simple marketplace.</p>
        </section>

        <section id="vision" className="ps-about-vision">
          <div className="ps-about-eyebrow">OUR VISION</div>
          <h2>A world where finding parking is easier — because the space already exists.</h2>
          <div className="ps-about-vision-grid">
            {[
              ["🏠","Use existing space","A driveway sitting empty during the day can serve someone who needs parking nearby."],
              ["🚗","Make arrival easier","Drivers can spend less time circling and more time getting where they actually need to be."],
              ["💰","Create value from existing space","Property owners can earn additional income from space they already have."],
              ["🌎","Build smarter communities","Thousands of underused spaces can become part of a more flexible parking network."],
            ].map(([icon,title,copy]) => (
              <div className="ps-about-card" key={title}>
                <span>{icon}</span><strong>{title}</strong><small>{copy}</small>
              </div>
            ))}
          </div>
          <P style={{ fontWeight: 800, color: C.navy, marginTop: 18, marginBottom: 0 }}>We believe the future of parking isn&apos;t only about building more spaces. It&apos;s about making better use of the spaces we already have.</P>
        </section>

        <section id="marketplace" className="ps-about-marketplace">
          <div className="ps-about-marketplace-title">
            <div className="ps-about-eyebrow">ONE MARKETPLACE. SHARED VALUE.</div>
            <h2>MyParkShare works when both sides win.</h2>
          </div>
          <div className="ps-about-marketplace-grid">
            <article className="ps-about-audience-card ps-about-host-card">
              <img
                className="ps-about-card-parker"
                src="/william-v3/web/768px/ParkShare_William_02_Thumbs_Up-768.webp"
                srcSet="/william-v3/web/480px/ParkShare_William_02_Thumbs_Up-480.webp 480w, /william-v3/web/768px/ParkShare_William_02_Thumbs_Up-768.webp 768w, /william-v3/web/1122px/ParkShare_William_02_Thumbs_Up-1122.webp 1122w"
                sizes="(max-width: 819px) 38vw, 175px"
                alt="William giving a thumbs up to MyParkShare Hosts"
                loading="lazy"
                decoding="async"
                draggable={false}
              />
              <div>
                <div className="ps-about-audience-label">FOR HOSTS</div>
                <h3>Your empty space has potential.</h3>
                <P>Make your driveway available when it works for you. Set your listing details, availability and applicable pricing options.</P>
                <P style={{ fontWeight: 800, color: C.navy }}>Your space. Your schedule. Your opportunity.</P>
              </div>
              <button onClick={onHostClick}>Explore Hosting →</button>
            </article>

            <article className="ps-about-audience-card ps-about-driver-card">
              <img
                className="ps-about-card-parker"
                src="/parker-v3/web/768px/ParkShare_Parker_16_Reading_A_Map-768.webp"
                srcSet="/parker-v3/web/480px/ParkShare_Parker_16_Reading_A_Map-480.webp 480w, /parker-v3/web/768px/ParkShare_Parker_16_Reading_A_Map-768.webp 768w, /parker-v3/web/1122px/ParkShare_Parker_16_Reading_A_Map-1122.webp 1122w"
                sizes="(max-width: 819px) 38vw, 224px"
                alt="Parker holding a map to help MyParkShare Drivers find parking"
                loading="lazy"
                decoding="async"
                draggable={false}
              />
              <div>
                <div className="ps-about-audience-label">FOR DRIVERS</div>
                <h3>Know where you&apos;re going to park.</h3>
                <p>Search available private parking near your destination, review the listing information and reserve the space that works for your plans.</p>
                <p style={{ fontWeight: 800 }}>Less searching. Less uncertainty. Better parking.</p>
              </div>
              <button onClick={onDriverClick}>Find Parking →</button>
            </article>
          </div>
        </section>

        <section id="parker" className="ps-about-parker">
          <div className="ps-about-parker-art">
            <img
              src="/william-parker-v2/web/768px/ParkShare_William_Parker_04_App_Phone_Showcase-768.webp"
              srcSet="/william-parker-v2/web/480px/ParkShare_William_Parker_04_App_Phone_Showcase-480.webp 480w, /william-parker-v2/web/768px/ParkShare_William_Parker_04_App_Phone_Showcase-768.webp 768w, /william-parker-v2/web/1122px/ParkShare_William_Parker_04_App_Phone_Showcase-1122.webp 1122w"
              sizes="(max-width: 819px) 70vw, 310px"
              style={{ aspectRatio: "4 / 5" }}
              alt="William and Parker together, with Parker holding the MyParkShare app on a phone"
              loading="lazy"
              decoding="async"
              draggable={false}
            />
          </div>
          <div className="ps-about-parker-copy">
            <div className="ps-about-eyebrow">MEET WILLIAM &amp; PARKER</div>
            <h2>Your friendly guides to sharing and parking.</h2>
            <P><strong>William supports our Hosts.</strong> He&apos;s here to help you get started, list your driveway and feel confident offering your available parking space for rent.</P>
            <P><strong>Parker is MyParkShare&apos;s friendly valet parker.</strong> He helps Drivers find the right space, understand their booking and go from searching to parked with confidence.</P>
            <P>Together, William and Parker bring a friendly, helpful face to both sides of MyParkShare—making it easier to share your space and find your place.</P>
            <P style={{ fontWeight: 800, color: C.navy, marginBottom: 0 }}>Helping Hosts share. Helping Drivers park.</P>
          </div>
        </section>

        <section id="canadian" className="ps-about-canadian">
          <div className="ps-about-canadian-copy">
            <h2>Built in Canada. Designed around a simple idea.</h2>
            <P style={{ color: C.navy }}>Communities already have an enormous amount of parking infrastructure. Much of it simply isn&apos;t being used all the time.</P>
            <P style={{ color: C.navy }}>MyParkShare was created to help make that existing space easier to share — creating more parking choices for Drivers and new opportunities for Hosts.</P>
            <P style={{ color: C.navy, fontWeight: 800, marginBottom: 0 }}>One driveway may seem small. Thousands of them can change how a community parks.</P>
          </div>
          <img
            src="/william-parker-v2/web/768px/ParkShare_William_Parker_27_Celebratory_Duo-768.webp"
            srcSet="/william-parker-v2/web/480px/ParkShare_William_Parker_27_Celebratory_Duo-480.webp 480w, /william-parker-v2/web/768px/ParkShare_William_Parker_27_Celebratory_Duo-768.webp 768w, /william-parker-v2/web/1122px/ParkShare_William_Parker_27_Celebratory_Duo-1122.webp 1122w"
            sizes="225px"
            alt="William and Parker celebrating MyParkShare, built in Canada"
            loading="lazy"
            decoding="async"
            draggable={false}
          />
        </section>

        <section className="ps-about-closing">
          <div className="ps-about-eyebrow">THE IDEA IS SIMPLE</div>
          <h2>The space is already there.</h2>
          <p>MyParkShare helps put it to better use.</p>
          <div className="ps-about-closing-actions">
            <button className="ps-about-closing-primary" onClick={onDriverClick}>Find Parking</button>
            <button className="ps-about-closing-secondary" onClick={onHostClick}>Become a Host</button>
          </div>
          <button className="ps-about-trust-link" onClick={onTrustClick}>Learn About Trust &amp; Safety →</button>
        </section>
      </div>

      </main>
      <HomeFooter onLegalClick={onLegalClick} onContactClick={onContactClick} onTrustClick={onTrustClick}
        onAboutClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} onHelpClick={onHelpClick} onHostClick={onHostClick} onDriverClick={onDriverClick} />
    </div>
  );
}

// The Host overview and dedicated mailer page share the same calculator.
function HostEarningsCalculator() {
  return <HostEarningsEstimator />;
}

function HostCalculatorPage({tab, onTabChange, user, onShowAuth, onSignOut, onLogoClick, onHostClick, onGetStarted = () => {}, onLegalClick, onContactClick, onTrustClick, onAboutClick, onHelpClick, onDriverClick}) {
  return (
    <div className="ps-host-calculator-page">
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&display=swap');`}</style>
      <Header
        isLandingPage
        tab={tab}
        onTabChange={onTabChange}
        onLogoClick={onLogoClick}
        user={user}
        onShowAuth={onShowAuth}
        onSignOut={onSignOut}
        onHostClick={onHostClick}
        onAboutClick={onAboutClick}
        onTrustClick={onTrustClick}
        onHelpClick={onHelpClick}
      />
      <main id="main-content" tabIndex={-1}>
        <div className="ps-calculator-layout">
          <div className="ps-calculator-intro">
            <p className="ps-calculator-eyebrow">Host earnings calculator</p>
            <h1>What could your <span>driveway earn?</span></h1>
            <p className="ps-calculator-description">A little unused space. A little extra income. Move the sliders to explore what's possible for your driveway.</p>
            <p className="ps-calculator-no-signup">Try it now. No sign-up needed.</p>
            <div className="ps-calculator-william">
              <p>“Your space is already there. Let's see what it could do for you.”<span>William · Your MyParkShare guide</span></p>
              <ResponsiveMascot family="william-v3" name="ParkShare_William_22_Presenting_Gold_Coin" alt="William presenting a gold dollar coin" sizes="220px" />
            </div>
          </div>
          <HostEarningsEstimator onGetStarted={onGetStarted} />
        </div>
        <section className="ps-calculator-next" aria-labelledby="ps-calculator-next-title">
          <h2 id="ps-calculator-next-title">Like the possibilities? Here's your next step.</h2>
          <ol>
            <li><span className="ps-calculator-step-number" aria-hidden="true">1</span><strong>Create your Host account.</strong><span>Start your application with MyParkShare.</span></li>
            <li><span className="ps-calculator-step-number" aria-hidden="true">2</span><strong>Prepare your listing.</strong><span>Add your space, photos, price and availability.</span></li>
            <li><span className="ps-calculator-step-number" aria-hidden="true">3</span><strong>Complete payment setup.</strong><span>Your listing can go live after MyParkShare approval and Stripe readiness.</span></li>
          </ol>
          <div className="ps-calculator-next-actions">
            <button type="button" onClick={onGetStarted}>Become a Host</button>
            <a href="/hosts" onClick={event => {if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {event.preventDefault(); onHostClick();}}}>Learn more about becoming a Host</a>
          </div>
        </section>
      </main>
      <HomeFooter onLegalClick={onLegalClick} onContactClick={onContactClick} onTrustClick={onTrustClick} onAboutClick={onAboutClick} onHelpClick={onHelpClick} onHostClick={onHostClick} onDriverClick={onDriverClick} hostFirst />
    </div>
  );
}

const HOST_SECTIONS = [
  { id: "earn", icon: "💰", title: "Earnings" },
  { id: "control", icon: "🎛️", title: "Control" },
  { id: "steps", icon: "📝", title: "How It Works" },
  { id: "why", icon: "⭐", title: "Why Host" },
  { id: "faq", icon: "❓", title: "FAQ" },
];

const HOST_FAQS = [
  { group: "Your Space", q: "Do I decide when my driveway is available?", a: "Yes. You choose when your parking space is available for Drivers to reserve. Keep your availability current so your space is only bookable when it works for you." },
  { group: "Your Space", q: "Do I set my own price?", a: "Yes. You choose which hourly, daily, weekly or monthly options to offer, and set a price for each. Your location, availability and nearby parking demand can help you decide what makes sense." },
  { group: "Your Space", q: "What if I need my driveway for myself?", a: "Update your availability whenever you know you'll need the space. Existing confirmed reservations should be handled according to MyParkShare's applicable booking and cancellation policies." },
  { group: "Your Space", q: "What type of parking space can I list?", a: "Eligible private parking spaces must meet MyParkShare's listing requirements and any applicable property, municipal, condominium, lease or other requirements. You must have the authority to offer the space." },
  { group: "Bookings & Earnings", q: "What happens after a Driver books my space?", a: "You'll have the reservation information available through MyParkShare. Make sure the reserved space is available during the confirmed time and that your parking instructions are clear and up to date." },
  { group: "Bookings & Earnings", q: "How do I get paid?", a: "Eligible Host earnings are distributed through MyParkShare's applicable payout process. You'll need to complete any required payment-account setup before receiving payouts." },
  { group: "Bookings & Earnings", q: "What fees does MyParkShare charge?", a: "Any applicable MyParkShare fees should be disclosed before they apply. Review MyParkShare's current pricing and Host terms for the details that apply to your listing and bookings." },
  { group: "Support & Safety", q: "What if something goes wrong with a reservation?", a: "Review the reservation details and use MyParkShare's available communication or support options when appropriate. Provide the relevant reservation information and a clear description of what happened if you need assistance." },
  { group: "Support & Safety", q: "Where can I learn more about Trust & Safety?", a: "Visit MyParkShare's Trust & Safety page for information about listings, responsible parking, payments, community expectations and support.", trustLink: true },
];

// ─── Host page — dedicated landing spot for the "For hosts" homepage card.
// Full policy-style page (hero, value prop, calculator, how-it-works,
// flexibility, location angle, benefits, host standards, FAQ, Parker tip,
// closing) using the same pill-nav pattern as Trust & Safety and About.
// ─────────────────────────────────────────────────────────────────────────────
function HostPage({ tab, onTabChange, onLogoClick, user, onShowAuth, onSignOut, onLegalClick, onContactClick, onTrustClick, onGetStarted, onAboutClick, onHelpClick, onHostClick, onDriverClick }) {
  const [openHostFaq, setOpenHostFaq] = useState(null);
  const scrollTo = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const P = ({ children, style }) => (
    <p style={{ fontSize: 13.5, lineHeight: 1.75, color: "#333", margin: "0 0 12px", ...style }}>{children}</p>
  );
  const UL = ({ items, style }) => (
    <ul style={{ margin: "0 0 12px", paddingLeft: 20, ...style }}>
      {items.map((item, i) => (
        <li key={i} style={{ fontSize: 13.5, lineHeight: 1.75, color: "#333", marginBottom: 4 }}>{item}</li>
      ))}
    </ul>
  );

  return (
    <div style={{ minHeight: "100vh", background: C.warmWhite }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&display=swap');`}</style>
      <Header tab={tab} onTabChange={onTabChange} onLogoClick={onLogoClick} user={user} onShowAuth={onShowAuth} onSignOut={onSignOut} onHostClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} onAboutClick={onAboutClick} onTrustClick={onTrustClick} onHelpClick={onHelpClick} />
      <main id="main-content" tabIndex={-1}>

      {/* Hero */}
      <div className="ps-host-hero" style={{ maxWidth: 460, margin: "0 auto", background: C.navy, padding: "32px 24px 26px", textAlign: "center" }}>
        <div className="ps-host-hero-copy">
          <div style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 700, fontSize: 11, color: C.amber, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8, opacity: 0.75 }}>Become a MyParkShare Host</div>
          <h1 style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 800, fontSize: 25, color: C.white, lineHeight: 1.3, margin: "0 0 16px" }}>Your driveway could be earning while you're not using it.</h1>
          <button onClick={onGetStarted} style={{ background: C.amber, color: C.navy, border: "none", borderRadius: 12, padding: "13px 28px", fontFamily: "'Poppins', sans-serif", fontSize: 14, fontWeight: 700, cursor: "pointer", width: "100%" }}>List Your Space</button>
        </div>
        <div className="ps-host-hero-visual">
          <ResponsiveMascot
            family="william-v3"
            name="ParkShare_William_27_Parking_Mascot"
            alt="William welcoming Hosts beside a parking sign"
            className="ps-mascot-host-hero"
            hero
            sizes="(max-width: 600px) 64vw, 280px"
          />
        </div>
      </div>

      {/* On-page nav */}
      <div className="ps-host-section-nav" style={{ maxWidth: 460, margin: "0 auto", padding: "20px 20px 0", display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
        {HOST_SECTIONS.map(s => (
          <button
            key={s.id}
            onClick={() => scrollTo(s.id)}
            style={{ background: C.amber, border: "2px solid " + C.white, boxShadow: "0 0 0 2px " + C.navy, color: C.navy, borderRadius: 20, fontFamily: "'Poppins', sans-serif", fontWeight: 700, fontSize: 11.5, padding: "7px 12px", cursor: "pointer", display: "flex", alignItems: "center", gap: 5 }}
          >
            <span>{s.icon}</span>{s.title}
          </button>
        ))}
      </div>

      <div className="ps-host-content" style={{ maxWidth: 460, margin: "0 auto", padding: "20px 24px 0", fontFamily: "'Poppins', sans-serif" }}>

        <section className="ps-host-intro" style={{ marginBottom: 20 }}>
          <P>Every day, driveways and private parking spaces sit empty for hours at a time.</P>
          <P style={{ margin: "0 0 4px" }}>While you're at work.</P>
          <P style={{ margin: "0 0 4px" }}>While you're away.</P>
          <P style={{ margin: "0 0 4px" }}>During events nearby.</P>
          <P>Or simply because you have more parking space than you need.</P>
          <P>MyParkShare helps turn that unused space into an opportunity.</P>
          <P>List your available parking space, choose when it's available and connect with Drivers looking for convenient parking nearby.</P>
          <P style={{ fontWeight: 700, color: C.navy, margin: 0 }}>Your space. Your schedule. Your opportunity.</P>
        </section>

        {/* Space You Already Have */}
        <section id="value" className="ps-host-value" style={{ scrollMarginTop: 20, marginBottom: 28, background: C.navy, borderRadius: 16, padding: "20px 20px" }}>
          <div style={{ color: C.amber, fontWeight: 700, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 6 }}>Put the Space You Already Have to Work.</div>
          <p style={{ fontWeight: 700, fontSize: 15, color: C.white, margin: "0 0 12px" }}>Your parking space is already an asset.</p>
          <p style={{ fontSize: 13.5, lineHeight: 1.75, color: "rgba(255,255,255,0.8)", margin: "0 0 6px" }}>You don't need to build anything.</p>
          <p style={{ fontSize: 13.5, lineHeight: 1.75, color: "rgba(255,255,255,0.8)", margin: "0 0 6px" }}>You don't need another property.</p>
          <p style={{ fontSize: 13.5, lineHeight: 1.75, color: "rgba(255,255,255,0.8)", margin: "0 0 10px" }}>You already have the space.</p>
          <p style={{ fontSize: 13.5, lineHeight: 1.75, color: "rgba(255,255,255,0.8)", margin: "0 0 10px" }}>MyParkShare gives homeowners and property owners a way to make better use of parking that might otherwise sit empty.</p>
          <p style={{ fontSize: 13.5, lineHeight: 1.75, color: "rgba(255,255,255,0.8)", margin: "0 0 10px" }}>Whether your space is available every weekday or only occasionally, you decide when sharing makes sense for you.</p>
          <p style={{ fontSize: 13.5, fontWeight: 700, color: C.amber, margin: 0 }}>Empty driveway? Put it to work.</p>
        </section>

        {/* What Could Your Driveway Earn */}
        <section id="earn" className="ps-host-earn" style={{ scrollMarginTop: 20, marginBottom: 28 }}>
          <div className="ps-host-earn-layout">
            <div className="ps-host-earn-copy">
              <div style={{ color: C.amber, fontWeight: 700, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 6 }}>What Could Your Driveway Earn?</div>
              <p style={{ fontWeight: 700, fontSize: 15, color: C.navy, margin: "0 0 12px" }}>A little unused space can add up.</p>
              <P className="ps-host-earn-intro">Your earning potential depends on your location, availability, pricing and local parking demand.</P>
              <div className="ps-host-earn-factors">
                {[
                  ["📍", "Location", "Where your space is."],
                  ["🚗", "Demand", "How many Drivers need parking nearby."],
                  ["🕐", "Availability", "When your space can be booked."],
                  ["🎟️", "Events", "Nearby events can create periods of increased demand."],
                  ["💵", "Pricing", "The hourly, daily, weekly and monthly prices you choose to offer."],
                ].map(([icon, title, desc]) => (
                  <div key={title}><span>{icon}</span><strong>{title}</strong><small>{desc}</small></div>
                ))}
              </div>
              <P className="ps-host-earn-transition" style={{ fontWeight: 700, color: C.navy, margin: 0 }}>Every driveway is different. Use the calculator below to explore what your space could potentially earn.</P>
            </div>

            <div className="ps-host-earn-calculator-column">
              <HostEarningsCalculator />
              <div className="ps-host-earn-cta" style={{ textAlign: "center", marginTop: 14 }}>
                <button onClick={onGetStarted} style={{ background: C.navy, color: C.white, border: "none", borderRadius: 12, padding: "13px 28px", fontFamily: "'Poppins', sans-serif", fontSize: 13.5, fontWeight: 700, cursor: "pointer", width: "100%" }}>List Your Space →</button>
              </div>
            </div>
          </div>
        </section>

        {/* You're Always in Control */}
        <section id="control" className="ps-host-control" style={{ scrollMarginTop: 20, marginBottom: 28 }}>
          <div style={{ color: C.amber, fontWeight: 700, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 6 }}>You're Always in Control</div>
          <p style={{ fontWeight: 700, fontSize: 15, color: C.navy, margin: "0 0 12px" }}>Your driveway. Your rules. Your schedule.</p>
          <P>It's your property. MyParkShare gives you control over the important details of your listing.</P>
          <div className="ps-host-control-grid" style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 12 }}>
            {[
              { icon: "🕐", t: "Choose your availability", d: "Decide when your parking space is available for Drivers to reserve." },
              { icon: "💵", t: "Set your price", d: "Choose which hourly, daily, weekly or monthly options to offer, and set a price for each." },
              { icon: "📍", t: "Set your parking instructions", d: "Show Drivers where to park and provide the information they need before arriving." },
              { icon: "📋", t: "Manage your listing", d: "Keep your photos, space details, restrictions and other important information up to date." },
            ].map((row, i) => (
              <div key={i} style={{ background: C.white, border: "1.5px solid " + C.concrete, borderRadius: 12, padding: "12px 14px" }}>
                <div className="ps-host-card-icon">{row.icon}</div>
                <div style={{ fontWeight: 700, fontSize: 13.5, color: C.navy, marginBottom: 2 }}>{row.t}</div>
                <div style={{ fontSize: 12.5, color: C.muted, lineHeight: 1.5 }}>{row.d}</div>
              </div>
            ))}
          </div>
          <P style={{ fontWeight: 700, color: C.navy, margin: 0 }}>You decide when your driveway works for you — and when it works for someone else.</P>
        </section>

        {/* Hosting Made Simple */}
        <section id="steps" className="ps-host-steps" style={{ scrollMarginTop: 20, marginBottom: 28 }}>
          <div style={{ color: C.amber, fontWeight: 700, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 6 }}>How MyParkShare Works</div>
          <p style={{ fontWeight: 700, fontSize: 15, color: C.navy, margin: "0 0 14px" }}>List. Set. Earn. Your space stays yours.</p>
          <div className="ps-host-steps-grid" style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 16 }}>
            {[
              { n: 1, icon: "🏠", word: "List", t: "Create your parking listing.", d: "Add your space, photos, parking details and instructions so Drivers know what you're offering." },
              { n: 2, icon: "🎛️", word: "Set", t: "Choose when it's available and what it costs.", d: "Set your availability, booking options and prices, and keep your listing information current." },
              { n: 3, icon: "💰", word: "Earn", t: "Get paid when Drivers book your space.", d: "When your available space is reserved, eligible Host earnings are paid according to MyParkShare's applicable payout process and terms." },
            ].map(step => (
              <div className="ps-host-step-card" key={step.n} style={{ display: "flex", gap: 12, background: C.white, border: "1.5px solid " + C.concrete, borderRadius: 14, padding: "14px 16px" }}>
                <div style={{ width: 28, height: 28, borderRadius: "50%", background: C.navy, color: C.amber, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 13, flexShrink: 0 }}>{step.n}</div>
                <div>
                  <div className="ps-host-step-word"><span>{step.icon}</span>{step.word}</div>
                  <div style={{ fontWeight: 700, fontSize: 14, color: C.navy, marginBottom: 3 }}>{step.t}</div>
                  <div style={{ fontSize: 12.5, color: "#333", lineHeight: 1.6 }}>{step.d}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="ps-host-video-card">
            <div className="ps-host-video-copy">
              <div className="ps-host-video-eyebrow">Your Host listing guide</div>
              <h3>Prepare your driveway listing in eight steps.</h3>
              <p>The listing wizard covers Location, Verify, Photos, Spots, Details, Availability, Pricing and Preview.</p>
              <p>Create your Host account and complete Stripe payment setup as well. Your listing goes live after MyParkShare staff approves your application and Stripe is ready.</p>
              <p>Watch the short Host overview below.</p>
            </div>
            <div className="ps-host-video-frame">
              <iframe
                src="https://www.youtube-nocookie.com/embed/yT3ZIq2OeIo?rel=0&playsinline=1"
                title="MyParkShare Host overview"
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            </div>
          </div>
          <P style={{ fontWeight: 700, color: C.navy, margin: "0 0 16px" }}>List. Set. Earn. That's MyParkShare.</P>
          <button onClick={onGetStarted} style={{ background: C.amber, color: C.navy, border: "none", borderRadius: 12, padding: "13px 28px", fontFamily: "'Poppins', sans-serif", fontSize: 13.5, fontWeight: 700, cursor: "pointer", width: "100%" }}>List Your Space →</button>
        </section>

        {/* Hosting That Fits Your Life */}
        <section id="flexible" className="ps-host-flexible" style={{ scrollMarginTop: 20, marginBottom: 28, background: C.amber, borderRadius: 16, padding: "20px 20px" }}>
          <div style={{ color: C.navy, fontWeight: 700, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 6, opacity: 0.75 }}>Hosting That Fits Your Life</div>
          <p style={{ fontWeight: 800, fontSize: 15, color: C.navy, margin: "0 0 12px" }}>You don't have to become a full-time Host.</p>
          <p style={{ fontSize: 13.5, lineHeight: 1.75, color: C.navy, margin: "0 0 12px" }}>MyParkShare is designed to work around your schedule. Make your space available regularly, occasionally, or only when you know you won't need it.</p>
          <div className="ps-host-flexible-grid" style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
            {[
              { icon: "💼", t: "While you're at work", d: "Make your driveway available during the hours you're normally away." },
              { icon: "✈️", t: "When you're travelling", d: "Your parking space doesn't have to sit empty while you're away." },
              { icon: "🎟️", t: "During local events", d: "Make your space available when nearby events create additional parking demand." },
              { icon: "📅", t: "When it works for you", d: "Offer your space regularly or only on the days and times that fit your schedule." },
            ].map((row, i) => (
              <div key={i} style={{ background: "rgba(255,255,255,0.78)", borderRadius: 10, padding: "10px 12px" }}>
                <div className="ps-host-card-icon">{row.icon}</div>
                <div style={{ fontWeight: 700, fontSize: 13, color: C.navy }}>{row.t}</div>
                <div style={{ fontSize: 12, color: C.navy, opacity: 0.8, marginTop: 2 }}>{row.d}</div>
              </div>
            ))}
          </div>
          <p style={{ fontWeight: 700, fontSize: 13.5, color: C.navy, margin: 0 }}>There is no single way to MyParkShare.</p>
        </section>

        {/* Location Creates Opportunity */}
        <section id="location" className="ps-host-location" style={{ scrollMarginTop: 20, marginBottom: 28 }}>
          <div style={{ color: C.amber, fontWeight: 700, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 6 }}>Location Creates Opportunity</div>
          <p style={{ fontWeight: 700, fontSize: 15, color: C.navy, margin: "0 0 12px" }}>Think about what's around you.</p>
          <P>You don't need to live downtown to have a useful parking space. Drivers need parking near the places they go every day.</P>
          <div className="ps-host-location-grid">
            {[
              ["🚉", "Transit & Commuting", "Stations, offices and employment areas."],
              ["🏥", "Hospitals & Healthcare", "Hospitals, clinics and medical destinations."],
              ["🎓", "Schools & Campuses", "Universities, colleges and other busy campuses."],
              ["🍽️", "Shopping & Dining", "Restaurants, shopping districts and neighbourhood destinations."],
              ["🏟️", "Sports & Entertainment", "Stadiums, arenas, concerts and entertainment districts."],
              ["✈️", "Travel & Events", "Airports, tourist destinations, festivals and special events."],
            ].map(([icon, title, description]) => (
              <div key={title}><span>{icon}</span><strong>{title}</strong><small>{description}</small></div>
            ))}
          </div>
          <P className="ps-host-location-close" style={{ fontWeight: 700, color: C.navy, margin: 0 }}>Sometimes a driveway that seems ordinary to you could be exactly where someone else needs to park.</P>
        </section>

        {/* Why Host With MyParkShare */}
        <section id="why" className="ps-host-why" style={{ scrollMarginTop: 20, marginBottom: 16 }}>
          <div style={{ textAlign: "center", marginBottom: 4 }}>
            <div style={{ color: C.amber, fontWeight: 700, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 6 }}>Why Host With MyParkShare?</div>
            <p style={{ fontWeight: 800, fontSize: 18, color: C.navy, margin: "0 0 10px" }}>Your driveway can do more than sit empty.</p>
            <P style={{ maxWidth: 820, margin: "0 auto 18px" }}>When you make an available parking space bookable, you're not only creating an opportunity for yourself. You're giving a Driver another place to park near somewhere they need to be.</P>
          </div>
          <div className="ps-host-why-grid" style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
            {[
              { icon: "💰", t: "Create value from unused space", d: "Turn available parking into an opportunity to earn additional income when Drivers book." },
              { icon: "🚗", t: "Give Drivers another option", d: "Your space could help someone park closer to work, transit, an appointment, an event or another destination nearby." },
              { icon: "🌎", t: "Make better use of the space we already have", d: "MyParkShare helps turn underused private parking into part of a more flexible parking network." },
            ].map((row, i) => (
              <div className="ps-host-why-card" key={i} style={{ display: "flex", gap: 12, background: C.white, border: "1.5px solid " + C.concrete, borderRadius: 14, padding: "14px 16px" }}>
                <div style={{ width: 36, height: 36, borderRadius: "50%", background: C.amberLight, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 17, flexShrink: 0 }}>{row.icon}</div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14, color: C.navy, marginBottom: 2 }}>{row.t}</div>
                  <div style={{ fontSize: 12.5, color: "#333", lineHeight: 1.5 }}>{row.d}</div>
                </div>
              </div>
            ))}
          </div>
          <p style={{ fontWeight: 700, fontSize: 13.5, color: C.navy, textAlign: "center", margin: 0 }}>One driveway might seem small. Thousands of them can change how a city parks.</p>
        </section>

        {/* Great Hosts Create Great Experiences */}
        <section id="great" className="ps-host-great" style={{ scrollMarginTop: 20, marginBottom: 28 }}>
          <div style={{ color: C.amber, fontWeight: 700, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 6 }}>Great Hosts Create Great Experiences</div>
          <p style={{ fontWeight: 700, fontSize: 15, color: C.navy, margin: "0 0 14px" }}>Make it easy for Drivers to know what to expect.</p>
          <div className="ps-host-great-grid">
            {[
              ["📋", "Keep your listing accurate", "Keep your photos, parking details, restrictions and availability up to date."],
              ["📍", "Make the space easy to understand", "Give Drivers clear instructions about where to enter and exactly where to park."],
              ["🕐", "Honour the reservation", "Keep the reserved space available and accessible during the confirmed parking time."],
              ["💬", "Communicate when needed", "Use MyParkShare's available communication options to share relevant reservation information or help resolve questions."],
            ].map(([icon, title, description]) => (
              <div key={title}><span>{icon}</span><strong>{title}</strong><small>{description}</small></div>
            ))}
          </div>
          <p className="ps-host-community-close">Good Hosts. Responsible Drivers. Better parking for everyone.</p>
        </section>

        {/* FAQ */}
        <section id="faq" className="ps-host-faq" style={{ scrollMarginTop: 20, marginBottom: 28 }}>
          <div style={{ textAlign: "center", marginBottom: 16 }}>
            <div style={{ color: C.amber, fontWeight: 700, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 6 }}>Host FAQ</div>
            <p style={{ fontWeight: 800, fontSize: 18, color: C.navy, margin: 0 }}>Questions about hosting?</p>
          </div>
          <div className="ps-host-faq-groups">
            {["Your Space", "Bookings & Earnings", "Support & Safety"].map(group => (
              <div className="ps-host-faq-group" key={group}>
                <h3>{group}</h3>
                <div className="ps-host-faq-stack">
                  {HOST_FAQS.map((f, i) => ({ ...f, i })).filter(f => f.group === group).map(f => {
                    const open = openHostFaq === f.i;
                    return (
                      <article className={"ps-host-faq-item" + (open ? " is-open" : "")} key={f.q}>
                        <button onClick={() => setOpenHostFaq(open ? null : f.i)} aria-expanded={open}>
                          <span>{f.q}</span><b>{open ? "−" : "+"}</b>
                        </button>
                        {open && <div className="ps-host-faq-answer"><p>{f.a}</p>{f.trustLink && <button onClick={onTrustClick}>Explore Trust &amp; Safety →</button>}</div>}
                      </article>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* William's Host Tip */}
        <section className="ps-host-parker-tip" style={{ marginBottom: 28 }}>
          <div style={{ color: C.amber, fontWeight: 700, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 10 }}>William's Host Tip</div>
          <div className="ps-host-tip-row">
            <img
              src="/william-v3/web/768px/ParkShare_William_18_Lightbulb_Moment-768.webp"
              srcSet="/william-v3/web/480px/ParkShare_William_18_Lightbulb_Moment-480.webp 480w, /william-v3/web/768px/ParkShare_William_18_Lightbulb_Moment-768.webp 768w, /william-v3/web/1122px/ParkShare_William_18_Lightbulb_Moment-1122.webp 1122w"
              sizes="(max-width: 600px) 92px, 130px"
              alt="William, the MyParkShare Guide, sharing a helpful Host tip"
              loading="lazy"
              decoding="async"
              draggable={false}
            />
            <div>Before your first booking, take a quick look at your listing from a Driver's point of view. Clear photos and simple parking instructions can make it much easier for someone to find the right space when they arrive.</div>
          </div>
          <p style={{ fontWeight: 700, fontSize: 13.5, color: C.navy, textAlign: "center", margin: "12px 0 0" }}>List. Set. Earn. Put your space to work.</p>
        </section>

        {/* Closing */}
        <section className="ps-host-closing" style={{ marginBottom: 28 }}>
          <div className="ps-host-closing-copy">
            <div className="ps-host-closing-eyebrow">Ready to Host?</div>
            <h2>Your driveway is already there. Let's put it to work.</h2>
            <p>List your available parking space, choose when it can be booked, and create an opportunity to earn when Drivers reserve it.</p>
            <button onClick={onGetStarted}>List Your Space →</button>
            <strong>List. Set. Earn.</strong>
          </div>
          <img
            className="ps-host-closing-parker"
            src="/william-v3/web/768px/ParkShare_William_22_Presenting_Gold_Coin-768.webp"
            srcSet="/william-v3/web/480px/ParkShare_William_22_Presenting_Gold_Coin-480.webp 480w, /william-v3/web/768px/ParkShare_William_22_Presenting_Gold_Coin-768.webp 768w, /william-v3/web/1122px/ParkShare_William_22_Presenting_Gold_Coin-1122.webp 1122w"
            sizes="205px"
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            draggable={false}
          />
        </section>
      </div>

      </main>
      <HomeFooter onLegalClick={onLegalClick} onContactClick={onContactClick} onTrustClick={onTrustClick} onAboutClick={onAboutClick} onHelpClick={onHelpClick} onHostClick={onHostClick} onDriverClick={onDriverClick} />
    </div>
  );
}

const DRIVER_SECTIONS = [
  { id: "find", icon: "🔎", title: "Find Parking" },
  { id: "know", icon: "📍", title: "Know Before You Go" },
  { id: "how", icon: "🚗", title: "How It Works" },
  { id: "confidence", icon: "🛡️", title: "Confidence" },
  { id: "faq", icon: "❓", title: "FAQ" },
];

function DriverPage({ tab, onTabChange, onLogoClick, user, onShowAuth, onSignOut, onLegalClick, onContactClick, onTrustClick, onFindParking, onAboutClick, onHostClick, onHelpClick, onDriverClick }) {
  const [openFaq, setOpenFaq] = useState(null);

  const scrollTo = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const knowCards = [
    { icon: "📷", title: "Photos", text: "See the parking space before you arrive." },
    { icon: "💰", title: "Price", text: "Understand the parking price and applicable fees before you book." },
    { icon: "📍", title: "Location", text: "See where the space is in relation to your destination." },
    { icon: "🚘", title: "Parking Instructions", text: "Know where and how the Host expects you to park." },
    { icon: "🕐", title: "Availability", text: "Choose parking that matches the time you need it." },
    { icon: "ℹ️", title: "Space Details", text: "Review size considerations, restrictions and important listing information." },
  ];

  // Locked Driver journey — simplified to three steps: Search. Book. Park.
  const steps = [
    { n: 1, title: "Search", text: "Enter where you're going and find available parking nearby." },
    { n: 2, title: "Book", text: "Choose the space that works for you and reserve it." },
    { n: 3, title: "Park", text: "Follow your booking details, pull in, and you're good to go." },
  ];

  const realLife = [
    { icon: "🏢", title: "Going to work", text: "Find parking near offices, transit or your regular commute." },
    { icon: "🏒", title: "Going to the game", text: "Reserve parking near sporting venues before the crowds arrive." },
    { icon: "🎵", title: "Going to an event", text: "Concerts, festivals and entertainment districts can create heavy parking demand." },
    { icon: "🏥", title: "Visiting a hospital", text: "Spend less time searching for parking when you've got somewhere important to be." },
    { icon: "🎓", title: "Going to campus", text: "Look for spaces near universities and colleges." },
    { icon: "🍽️", title: "Going out", text: "Find parking near restaurants, shopping and busy neighbourhoods." },
  ];

  const confidenceCards = [
    { icon: "🔒", title: "Secure Payments", text: "Complete your booking and payment through MyParkShare's checkout." },
    { icon: "📋", title: "Clear Listings", text: "Review photos, parking details, restrictions and Host instructions before reserving." },
    { icon: "💬", title: "Community Feedback", text: "Ratings and reviews can help Drivers make more informed decisions as the community grows." },
    { icon: "🛡️", title: "Trust & Safety", text: "Community expectations and marketplace guidance help create a more responsible experience." },
  ];

  const greatDriverCards = [
    { icon: "🕐", title: "Respect the reservation", text: "Arrive and leave within your confirmed parking time." },
    { icon: "📍", title: "Park where you're expected", text: "Follow the Host's instructions and use only the space you've reserved." },
    { icon: "🏠", title: "Respect the property", text: "Keep driveways, garages, sidewalks, and access points clear." },
    { icon: "💬", title: "Communicate when needed", text: "If something changes or you're unsure about the space, use MyParkShare's available communication options." },
  ];

  const faqGroups = [
    {
      title: "Booking",
      items: [
        {
          q: "Do I need to reserve parking in advance?",
          a: "You can book available parking ahead of time so you know where you're going to park before you arrive. Availability depends on the individual space and time you need it.",
        },
        {
          q: "What happens after I book?",
          a: "You'll receive your reservation details, including the parking location, booked time, and available Host instructions. Review them before you leave so you know where you're going and where to park.",
        },
        {
          q: "Can I park a large vehicle?",
          a: "Check the listing's photos, space details, and restrictions before booking. If you're unsure whether your vehicle will fit, contact the Host before reserving the space.",
        },
      ],
    },
    {
      title: "Your Reservation",
      items: [
        {
          q: "How do I know where to park?",
          a: "Your booking includes the parking location and available listing details. Review the photos and Host instructions before you arrive so you know exactly where to park.",
        },
        {
          q: "Can I extend my parking time?",
          a: "If the space is still available, you may be able to add more time to your booking. Always extend your booking before your current parking time ends.",
        },
        {
          q: "What if I'm running late?",
          a: "If you're arriving late, review your booking and let the Host know when appropriate. If you need to stay beyond your booked time, check whether the space is available and extend your booking before it ends.",
        },
        {
          q: "What if the parking space isn't what I expected?",
          a: "Review the listing details and parking instructions first. If the space is significantly different from the listing or you can't use it as expected, contact MyParkShare Support for help.",
        },
      ],
    },
    {
      title: "Payments & Safety",
      items: [
        {
          q: "How do payments work?",
          a: "Complete your booking and payment through MyParkShare's checkout. You'll see the applicable parking price and fees before confirming your reservation.",
        },
        {
          q: "Where can I learn more about Trust & Safety?",
          a: "Visit MyParkShare's Trust & Safety page to learn about listing expectations, responsible parking, payments, community standards, and support.",
          trustLink: true,
        },
      ],
    },
  ];

  const faqItems = faqGroups.flatMap(group => group.items);

  return (
    <div className="ps-driver-v2-page">
      <Header
        tab={tab}
        onTabChange={onTabChange}
        onLogoClick={onLogoClick}
        user={user}
        onShowAuth={onShowAuth}
        onSignOut={onSignOut}
        onHostClick={onHostClick}
        onAboutClick={onAboutClick}
        onTrustClick={onTrustClick}
        onHelpClick={onHelpClick}
      />
      <main id="main-content" tabIndex={-1}>

      {/* 1 — Hero */}
      <section className="ps-driver-v2-hero">
        <div className="ps-driver-v2-hero-copy">
          <div className="ps-driver-v2-eyebrow">FOR MYPARKSHARE DRIVERS</div>
          <h1>Parking shouldn't be the hardest part of getting there.</h1>
          <p>Search for private parking near where you're going, book your space and arrive knowing where you're going to park.</p>
          <button className="ps-driver-v2-primary" onClick={onFindParking}>Find Parking →</button>
        </div>
        <div className="ps-driver-v2-hero-art">
          <div className="ps-driver-v2-hero-parker">
            <ResponsiveMascot
              family="parker-v3"
              name="ParkShare_Parker_04_ParkShare_App"
              alt="Parker showing Drivers the MyParkShare parking app on his phone"
              className="ps-mascot-driver-hero"
              hero
              sizes="(max-width: 600px) 58vw, 245px"
            />
          </div>
          <div className="ps-driver-v2-hero-note">
            <strong>Your destination.</strong>
            <span>Your parking spot. Your time.</span>
          </div>
        </div>
      </section>

      <nav className="ps-driver-v2-section-nav" aria-label="Driver page sections">
        {DRIVER_SECTIONS.map(section => (
          <button key={section.id} onClick={() => scrollTo(section.id)}>
            <span>{section.icon}</span>{section.title}
          </button>
        ))}
      </nav>

      <div className="ps-driver-v2-main">
        {/* 2 — Find Parking That Fits Your Plans */}
        <section id="find" className="ps-driver-v2-find">
          <div className="ps-driver-v2-intro">
            <p>You already know where you're going. MyParkShare helps with what comes next.</p>
            <p>Search the area, compare your options and book the parking space that works for your plans.</p>
            <strong>Spend less time looking for parking and more time getting where you're going.</strong>
          </div>
          <div className="ps-driver-v2-find-card">
            <div className="ps-driver-v2-eyebrow">FIND PARKING THAT FITS YOUR PLANS</div>
            <h2>Where are you going?</h2>
            <p>Search near your destination and explore parking options offered by local Hosts.</p>
            <button className="ps-driver-v2-primary" onClick={onFindParking}>🔎 Search Parking</button>
          </div>
        </section>

        {/* 3 — Know Before You Go */}
        <section id="know" className="ps-driver-v2-section">
          <div className="ps-driver-v2-section-heading">
            <div className="ps-driver-v2-eyebrow">KNOW BEFORE YOU GO</div>
            <h2>A parking space shouldn't come with surprises.</h2>
            <p>Review the information available for a listing before you book so you can choose a space that fits your vehicle, schedule and destination.</p>
          </div>
          <div className="ps-driver-v2-know-grid">
            {knowCards.map(card => (
              <article key={card.title} className="ps-driver-v2-white-card">
                <span className="ps-driver-v2-card-icon">{card.icon}</span>
                <h3>{card.title}</h3>
                <p>{card.text}</p>
              </article>
            ))}
          </div>
          <strong className="ps-driver-v2-section-close">The more you know before you arrive, the easier parking becomes.</strong>
        </section>

        {/* 4 — How MyParkShare Works */}
        <section id="how" className="ps-driver-v2-section">
          <div className="ps-driver-v2-section-heading">
            <div className="ps-driver-v2-eyebrow">HOW MYPARKSHARE WORKS</div>
            <h2>From search to parked in three simple steps.</h2>
          </div>
          <div className="ps-driver-v2-steps-grid">
            {steps.map(step => (
              <article key={step.n} className="ps-driver-v2-white-card ps-driver-v2-step-card">
                <span className="ps-driver-v2-step-number">{step.n}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </article>
            ))}
          </div>
          <strong className="ps-driver-v2-section-close">Parking handled. Now go enjoy where you're actually going.</strong>
        </section>

        {/* 5 — Parking for Real Life */}
        <section className="ps-driver-v2-real-life">
          <div className="ps-driver-v2-eyebrow ps-driver-v2-eyebrow-dark">PARKING FOR REAL LIFE</div>
          <h2>Wherever life takes you.</h2>
          <div className="ps-driver-v2-life-grid">
            {realLife.map(card => (
              <article key={card.title}>
                <span className="ps-driver-v2-card-icon">{card.icon}</span>
                <h3>{card.title}</h3>
                <p>{card.text}</p>
              </article>
            ))}
          </div>
        </section>

        {/* 6 — Park Closer */}
        <section className="ps-driver-v2-section ps-driver-v2-location">
          <div className="ps-driver-v2-section-heading">
            <div className="ps-driver-v2-eyebrow">PARK CLOSER TO WHERE YOU'RE GOING</div>
            <h2>Think beyond the parking lot.</h2>
            <p>Private parking may be available near the places people visit every day:</p>
          </div>
          <div className="ps-driver-v2-location-grid">
            {["Transit stations", "Offices", "Hospitals", "Universities", "Restaurants", "Shopping", "Stadiums", "Entertainment districts", "Airports", "Tourist destinations", "Festivals", "Busy neighbourhoods"].map(item => <span key={item}>{item}</span>)}
          </div>
          <strong className="ps-driver-v2-section-close">Sometimes the best parking space isn't in a parking lot at all.</strong>
        </section>

        {/* 7 — Parking With Confidence */}
        <section id="confidence" className="ps-driver-v2-confidence">
          <div className="ps-driver-v2-eyebrow">PARKING WITH CONFIDENCE</div>
          <h2>Know what you're booking.</h2>
          <div className="ps-driver-v2-confidence-grid">
            {confidenceCards.map(card => (
              <article key={card.title}>
                <span className="ps-driver-v2-card-icon">{card.icon}</span>
                <h3>{card.title}</h3>
                <p>{card.text}</p>
              </article>
            ))}
          </div>
          <button className="ps-driver-v2-text-link" onClick={onTrustClick}>Learn About Trust &amp; Safety →</button>
        </section>

        {/* 8 — Great Drivers Create Great Experiences */}
        <section className="ps-driver-v2-section ps-driver-v2-great">
          <div className="ps-driver-v2-section-heading">
            <div className="ps-driver-v2-eyebrow">GREAT DRIVERS CREATE GREAT EXPERIENCES</div>
            <h2>Park like a good neighbour.</h2>
          </div>
          <div className="ps-driver-v2-great-grid">
            {greatDriverCards.map(card => (
              <article key={card.title} className="ps-driver-v2-white-card">
                <span className="ps-driver-v2-card-icon">{card.icon}</span>
                <h3>{card.title}</h3>
                <p>{card.text}</p>
              </article>
            ))}
          </div>
          <strong className="ps-driver-v2-section-close">Good Hosts. Responsible Drivers. Better parking for everyone.</strong>
        </section>

        {/* 9 — Parker's Driver Tip */}
        <section className="ps-driver-v2-parker-tip">
          <div className="ps-driver-v2-eyebrow">PARKER'S DRIVER TIP</div>
          <div className="ps-driver-v2-parker-tip-row">
            <ResponsiveMascot
              family="parker-v3"
              name="ParkShare_Parker_06_Parking_Pin"
              alt="Parker leaning on the MyParkShare parking pin and sharing a Driver tip"
              sizes="(max-width: 600px) 28vw, 145px"
            />
            <div className="ps-driver-v2-parker-tip-bubble">
              Before you leave, take a quick look at your parking instructions. Knowing exactly where you're going to park can make arrival a whole lot easier.
            </div>
          </div>
          <strong>Search. Book. Park. Get on with your day.</strong>
        </section>

        {/* 10 — Driver FAQ */}
        <section id="faq" className="ps-driver-v2-section ps-driver-v2-faq">
          <div className="ps-driver-v2-section-heading">
            <div className="ps-driver-v2-eyebrow">DRIVER FAQ</div>
            <h2>Questions before you park?</h2>
          </div>

          <div className="ps-driver-v2-faq-groups">
            {faqGroups.map(group => (
              <div key={group.title} className="ps-driver-v2-faq-group">
                <h3>{group.title}</h3>
                <div className="ps-driver-v2-faq-stack">
                  {group.items.map(item => {
                    const index = faqItems.findIndex(f => f.q === item.q);
                    const open = openFaq === index;
                    return (
                      <article key={item.q} className={"ps-driver-v2-faq-item" + (open ? " is-open" : "")}>
                        <button onClick={() => setOpenFaq(open ? null : index)} aria-expanded={open}>
                          <span>{item.q}</span>
                          <b>{open ? "−" : "+"}</b>
                        </button>
                        {open && (
                          <div className="ps-driver-v2-faq-answer">
                            <p>{item.a}</p>
                            {item.trustLink && <button className="ps-driver-v2-text-link" onClick={onTrustClick}>Explore Trust &amp; Safety →</button>}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 11 — Final Conversion CTA */}
        <section className="ps-driver-v2-final">
          <div className="ps-driver-v2-final-copy">
            <div className="ps-driver-v2-eyebrow">READY TO PARK?</div>
            <h2>Your destination is set. Let's find your parking spot.</h2>
            <p>Search available private parking near where you're going and reserve the space that works for you.</p>
            <button className="ps-driver-v2-primary" onClick={onFindParking}>Find Parking →</button>
            <strong>Search. Book. Park.</strong>
          </div>
          <img
            className="ps-driver-v2-final-parker"
            src="/parker-v2/web/768px/ParkShare_Parker_07_Giving_Directions-768.webp"
            srcSet="/parker-v2/web/480px/ParkShare_Parker_07_Giving_Directions-480.webp 480w, /parker-v2/web/768px/ParkShare_Parker_07_Giving_Directions-768.webp 768w, /parker-v2/web/1122px/ParkShare_Parker_07_Giving_Directions-1122.webp 1122w"
            sizes="205px"
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            draggable={false}
          />
        </section>
      </div>

      </main>
      <HomeFooter onLegalClick={onLegalClick} onContactClick={onContactClick} onTrustClick={onTrustClick} onAboutClick={onAboutClick} onHelpClick={onHelpClick} onHostClick={onHostClick} onDriverClick={onDriverClick} />
    </div>
  );
}

// ─── Help Centre content, grouped by audience then sub-topic. Kept as data
// (not JSX) so the accordion/search UI below can filter and render it
// generically, and so adding a question later is a one-line edit.
// ─────────────────────────────────────────────────────────────────────────────

const HELP_DATA = [
  {
    id: "drivers", icon: "🚗", title: "Drivers",
    groups: [
      { sub: "Finding & Booking Parking", items: [
        { q: "How do I find parking?", a: "Enter the location where you need parking and browse available MyParkShare spaces nearby. Review the listing details, price, availability and parking instructions before making your reservation." },
        { q: "What should I check before booking?", a: "Review the location, photographs, available times, price, vehicle restrictions and any instructions provided by the Host. Make sure the parking space is suitable for your vehicle before confirming your reservation." },
        { q: "How do I know where to park?", a: "Your reservation and listing information should provide the details you need to identify the correct parking space. Always review the Host's parking instructions before arriving." },
        { q: "Can I book parking in advance?", a: "Where availability allows, MyParkShare lets you reserve parking ahead of your arrival so you can plan your trip knowing where you're going to park." },
        ...(LEGAL_POLICY_PREVIEW ? [{ q: "How do hourly, daily, weekly and monthly prices work?", a: "Hosts choose which rates to offer. Daily pricing caps 24 elapsed hours, weekly pricing caps 168 elapsed hours, and monthly pricing runs to the corresponding local date and time in the next month, using that month's last day if needed. Your confirmed arrival and departure determine when you may park. A price cap does not grant extra time or automatic renewal." }] : []),
        { q: "What if there are no spaces near my destination?", a: "Try adjusting your search area, dates or times. MyParkShare availability will continue to grow as more Hosts join the community." },
      ]},
      { sub: "Managing Your Reservation", items: [
        { q: "Where can I find my reservation?", a: LEGAL_POLICY_PREVIEW ? "Registered Drivers can find reservations in their MyParkShare account. Guest Drivers use the private booking-management link emailed with their confirmation. Keep that link confidential and contact support if you lose it." : "Your MyParkShare account provides access to your booking information and relevant reservation details." },
        { q: "How do I contact a Host?", a: LEGAL_POLICY_PREVIEW ? "Registered Drivers can use the available messaging option on a listing or reservation and return through Messages. Guest checkout does not include account messaging; guests can contact MyParkShare Support with their reservation reference." : "Open the relevant listing or reservation and use the available messaging option to contact the Host. You can return to the conversation through the Messages area of your MyParkShare account." },
        { q: "Can I change my reservation?", a: "Available modification options depend on the reservation and MyParkShare's applicable booking policies. Check your reservation details for the options currently available." },
        { q: "Can I extend my parking time?", a: LEGAL_POLICY_PREVIEW ? "Request additional time through your account or private guest booking page before your reservation ends. Extra time needs an availability check, any required payment and confirmation of the new departure, even when a price cap makes the extension free. The original accepted cancellation rule stays with the reservation." : "If additional time is available for the space, MyParkShare may provide an option to extend your reservation. Always extend your booking before your existing reservation ends." },
        { q: "What happens if I'm late?", a: "Your reservation only covers the confirmed booking period. If you expect to remain longer, check whether additional time is available and extend your reservation when possible." },
        { q: "What if I can't find the parking space?", a: "Review the listing photographs, address and Host instructions first. If you still cannot identify the correct space, use the available MyParkShare communication or support options rather than parking somewhere you're unsure about." },
      ]},
      { sub: "Cancellations", items: [
        { q: "Can I cancel a reservation?", a: "For new scheduled stays of seven days (168 hours) or longer, cancel at least 24 hours before arrival for a full refund including the service fee. Shorter scheduled stays need one hour of notice. Existing bookings keep their accepted terms. Later cancellations and Book Now reservations need MyParkShare support review. Check the terms shown at checkout and in your reservation." },
        { q: "What if the parking space isn't available when I arrive?", a: LEGAL_POLICY_PREVIEW ? `Do not park in another space without authorization or enter an unsafe area. Contact support promptly with your reservation reference and safely collected details. Under ${LEGAL_POLICY_FINAL_RELEASE ? "the policy" : "the proposed policy"}, a verified loss of all usable parking entitles you to a full refund of the affected payment and service fee; a partial loss entitles you to an appropriate partial refund, with applicable tax adjustments. Reporting a problem alone does not cancel a booking or establish fault.` : "Do not park somewhere else on the property unless you're clearly authorized to do so. Document the issue where appropriate and use MyParkShare's available support options so the situation can be reviewed." },
      ]},
    ],
  },
  {
    id: "hosts", icon: "🏠", title: "Hosts",
    groups: [
      { sub: "Getting Started", items: [
        { q: "Who can become a MyParkShare Host?", a: "People who have the authority to offer an eligible parking space may be able to list it through MyParkShare, subject to MyParkShare's applicable terms and policies. Hosts are responsible for ensuring they're permitted to offer the space." },
        { q: "What types of parking spaces can I list?", a: "Eligible spaces may include residential driveways and other suitable private parking spaces where the Host has the authority to offer parking. Listings should accurately describe the space and any relevant restrictions." },
        { q: "How do I create a listing?", a: "Provide the requested information about your parking space, including its location, photographs, availability, pricing, vehicle restrictions and parking instructions. Clear information makes it easier for Drivers to book confidently." },
        { q: "How much should I charge?", a: "Choose which hourly, daily, weekly or monthly options to offer, and set a price for each. Consider your location, nearby destinations, local parking options, availability and demand when choosing your prices." },
      ]},
      { sub: "Availability & Bookings", items: [
        { q: "Do I have to make my space available every day?", a: "No. You decide when your parking space is available." },
        { q: "Can I change my availability?", a: "Yes. Keep your availability current so Drivers can only reserve your space when it's genuinely available." },
        { q: "What if I need my driveway for myself?", a: "Your property remains yours. Update your availability whenever you need the parking space for yourself, household members or guests. Existing confirmed reservations should be respected in accordance with MyParkShare's applicable booking policies." },
        { q: "What should I do before a Driver arrives?", a: "Make sure the reserved space is available and reasonably easy to identify. Check that your listing photographs and instructions accurately reflect what the Driver will encounter." },
        { q: "What makes a great MyParkShare Host?", a: "Accurate information, clear photographs, reliable availability, straightforward instructions and respectful communication can all contribute to a better Driver experience." },
      ]},
      { sub: "Host Earnings & Payouts", items: [
        { q: "How do Hosts earn money?", a: "When Drivers book eligible parking spaces through MyParkShare, Hosts can earn income from those reservations according to MyParkShare's applicable pricing, fee and payout terms." },
        { q: "When do I get paid?", a: LEGAL_POLICY_PREVIEW ? "Stripe fund availability and bank payouts depend on account verification, balances, payout schedules, reserves and bank processing. There is no fixed payout-date promise or promise that funds are held until parking ends. Review Payments and Host Payouts for the full explanation." : "Payout timing depends on MyParkShare's current payment and payout process. Your account and applicable MyParkShare payment information should provide the most current details." },
        { q: "Does MyParkShare charge Hosts a fee?", a: LEGAL_POLICY_PREVIEW ? "The MyParkShare service fee is currently 15% of the parking subtotal and is added to the Driver's total. Stripe processing and applicable account fees are separate adjustments to Host proceeds. Review Payments and Host Payouts for the complete fee and refund allocation." : "Any applicable MyParkShare fees should be clearly disclosed before they apply. Review MyParkShare's current pricing and Host terms for details." },
        { q: "Are MyParkShare earnings taxable?", a: "Income earned through sharing a parking space may have tax implications. Hosts are responsible for understanding and complying with their own tax obligations. Consider consulting a qualified tax professional if you're unsure how the rules apply to you." },
      ]},
    ],
  },
  {
    id: "payments", icon: "💳", title: "Payments & Accounts",
    groups: [
      { sub: "Payments", items: [
        { q: "How do Drivers pay?", a: "Available payment methods are presented through the MyParkShare booking process. Payments should be completed through MyParkShare rather than arranging separate cash payments with a Host." },
        { q: "Is my payment information secure?", a: "MyParkShare uses payment infrastructure designed to facilitate transactions without requiring Hosts and Drivers to exchange payment information directly. For more information, review MyParkShare's Privacy Policy and applicable payment terms." },
        { q: "Will I receive a booking confirmation?", a: "After a successful reservation, Drivers should receive confirmation containing relevant booking information. Always verify that your reservation has been successfully confirmed before relying on the parking space." },
      ]},
      { sub: "Your Account", items: [
        { q: "Do I need a MyParkShare account?", a: LEGAL_POLICY_PREVIEW ? `You can browse parking and, where guest checkout is available, book using ${LEGAL_POLICY_FINAL_RELEASE ? "your full name, email and vehicle details" : "your email and vehicle details"} without creating an account or password. Your private confirmation link manages that guest reservation. Hosting and account-only features such as messaging and reviews require an account.` : "Certain MyParkShare features, including making reservations and managing listings, may require an account." },
        { q: "What if I forget my password?", a: "Use the password recovery option on the sign-in screen and follow the instructions provided." },
        { q: "How do I update my information?", a: "Account information can be managed through the options available within your MyParkShare account." },
      ]},
    ],
  },
  {
    id: "trust", icon: "🛡️", title: "Trust & Safety",
    groups: [
      { sub: "A Community Built on Trust", items: [
        { q: "How does MyParkShare promote safe, reliable experiences?", a: "MyParkShare is building its marketplace around transparency, accurate listings, accountability and respect between Hosts and Drivers. Everyone using MyParkShare is expected to follow applicable MyParkShare policies and treat people and property respectfully." },
        { q: "What information should Hosts provide?", a: "Hosts should provide accurate photographs, parking instructions, availability, restrictions and other information Drivers reasonably need to understand the space they're booking." },
        { q: "What are Drivers responsible for?", a: "Drivers should park only in their reserved space, follow applicable instructions, respect the property and leave within their confirmed reservation period." },
        { q: "What should I do if something goes wrong?", a: "Use MyParkShare's available support options and provide the relevant reservation information along with a clear description of what happened. For emergencies or situations involving immediate personal safety, contact the appropriate local emergency or public safety service first." },
        ...(LEGAL_POLICY_PREVIEW ? [{ q: "Does MyParkShare provide insurance or a damage guarantee?", a: "No. An ordinary MyParkShare reservation does not include Platform-provided insurance or a damage guarantee. Hosts should check coverage for paid parking with their insurer; Drivers should understand their vehicle coverage. The Safety, Insurance and Liability Policy explains responsibilities while preserving applicable legal rights." }] : []),
      ]},
    ],
  },
];

// Ask Parker uses the same question-and-answer objects as the Help Centre,
// keeping quick answers and the full FAQ synchronized from one source.
const ASK_PARKER_QUESTIONS = [
  "How do I find parking?",
  "How do I create a listing?",
  "How do Drivers pay?",
  "How do I contact a Host?",
  "Can I cancel a reservation?",
];

const HELP_TOPICS = ASK_PARKER_QUESTIONS.map(question =>
  HELP_DATA.flatMap(category => category.groups)
    .flatMap(group => group.items)
    .find(item => item.q === question)
).filter(Boolean);

function HelpAccordionItem({ q, a, isOpen, onToggle }) {
  return (
    <div style={{ background: C.white, border: "1.5px solid " + C.concrete, borderRadius: 12, overflow: "hidden" }}>
      <button
        onClick={onToggle}
        style={{ width: "100%", textAlign: "left", background: "none", border: "none", padding: "13px 14px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, cursor: "pointer" }}
      >
        <span style={{ fontFamily: "'Poppins', sans-serif", fontWeight: 700, fontSize: 13, color: C.navy }}>{q}</span>
        <span style={{ fontSize: 15, color: C.amber, flexShrink: 0, transform: isOpen ? "rotate(45deg)" : "none", transition: "transform 0.15s" }}>+</span>
      </button>
      {isOpen && (
        <div style={{ padding: "0 14px 14px" }}>
          <p style={{ fontFamily: "'Poppins', sans-serif", fontSize: 12.5, lineHeight: 1.65, color: "#333", margin: 0 }}>{a}</p>
        </div>
      )}
    </div>
  );
}

// ─── Help Centre — search up top, four category cards that jump to a
// section, and every question rendered as a collapsed accordion so the
// page doesn't feel enormous on mobile even though it holds ~40 answers.
// Parker gets the "customer care" headset pose here, extending his role
// as guide into support specifically.
// ─────────────────────────────────────────────────────────────────────────────
function HelpPage({ tab, onTabChange, onLogoClick, user, onShowAuth, onSignOut, onLegalClick, onContactClick, onTrustClick, onAboutClick, onHostClick, onDriverClick }) {
  const [query, setQuery] = useState("");
  const [openKeys, setOpenKeys] = useState(() => new Set());

  const toggle = (key) => {
    setOpenKeys(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  const scrollTo = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const q = query.trim().toLowerCase();
  const searching = q.length > 0;

  const searchResults = searching
    ? HELP_DATA.flatMap(cat =>
        cat.groups.flatMap((grp, gi) =>
          grp.items
            .map((item, ii) => ({ ...item, key: cat.id + "-" + gi + "-" + ii, catTitle: cat.title, catIcon: cat.icon }))
            .filter(item => item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q))
        )
      )
    : [];

  return (
    <div className="ps-help-page" style={{ minHeight: "100vh", background: C.warmWhite }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&display=swap');

        .ps-help-page,
        .ps-help-page * { box-sizing: border-box; }

        .ps-help-hero {
          max-width: 1180px;
          margin: 26px auto 0;
          display: grid;
          grid-template-columns: 1.08fr .92fr;
          border-radius: 22px;
          overflow: hidden;
          box-shadow: 0 12px 30px rgba(14,27,46,.10);
        }
        .ps-help-hero-copy {
          background: ${C.navy};
          padding: 50px 48px 46px;
          display: flex;
          flex-direction: column;
          justify-content: center;
        }
        .ps-help-eyebrow {
          font-family: 'Poppins', sans-serif;
          font-size: 11px;
          font-weight: 800;
          color: ${C.amber};
          text-transform: uppercase;
          letter-spacing: .07em;
          margin-bottom: 10px;
        }
        .ps-help-hero h1 {
          font-family: 'Poppins', sans-serif;
          font-size: clamp(34px, 4vw, 52px);
          line-height: 1.05;
          font-weight: 800;
          color: ${C.white};
          margin: 0 0 14px;
          letter-spacing: -.025em;
        }
        .ps-help-hero-copy p {
          font-family: 'Poppins', sans-serif;
          color: rgba(255,255,255,.78);
          font-size: 15px;
          line-height: 1.75;
          margin: 0 0 24px;
          max-width: 610px;
        }
        .ps-help-search {
          display: flex;
          align-items: center;
          gap: 11px;
          background: ${C.white};
          border-radius: 13px;
          padding: 14px 16px;
          max-width: 650px;
          box-shadow: 0 6px 18px rgba(0,0,0,.12);
        }
        .ps-help-search input {
          flex: 1;
          min-width: 0;
          border: 0;
          outline: 0;
          background: transparent;
          font-family: 'Poppins', sans-serif;
          font-size: 14px;
          color: ${C.navy};
        }
        .ps-help-hero-art {
          background: ${C.amber};
          min-height: 380px;
          padding: 34px 38px 30px;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .ps-help-support-visual {
          width: 100%;
          max-width: 390px;
          text-align: center;
          font-family: 'Poppins', sans-serif;
          color: ${C.navy};
        }
        .ps-help-parker-frame {
          width: min(100%, 240px);
          height: auto;
          margin: 0 auto 14px;
          padding: 0;
          background: transparent;
          border: 0;
          border-radius: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: visible;
          box-shadow: none;
        }
        .ps-help-parker-frame img {
          display: block;
          width: 100%;
          height: auto;
          max-width: 100%;
          object-fit: contain;
          object-position: center center;
          margin: 0;
        }
        .ps-help-small-parker-frame {
          width: 285px;
          height: 176px;
          flex: 0 0 285px;
          position: relative;
          overflow: visible;
        }
        .ps-help-small-parker-card {
          position: absolute;
          left: 0;
          top: 0;
          width: 225px;
          height: 176px;
          background: ${C.white};
          border: 3px solid ${C.navy};
          border-radius: 26px;
          overflow: visible;
          box-shadow: 0 4px 12px rgba(14,27,46,.08);
        }
        .ps-help-small-parker-card img {
          position: absolute;
          left: -10px;
          top: -24px;
          width: 305px;
          height: auto;
          max-width: none;
          margin: 0;
          object-fit: contain;
          pointer-events: none;
          z-index: 2;
          /* Crop only the lower body; keep Parker's single presenting hand visible. */
          clip-path: inset(0 0 56% 0);
        }
        @media (max-width: 820px) {
          .ps-help-small-parker-frame {
            width: 245px;
            height: 156px;
            flex-basis: 245px;
          }
          .ps-help-small-parker-card {
            width: 195px;
            height: 156px;
            border-radius: 24px;
          }
          .ps-help-small-parker-card img {
            width: 260px;
            left: -9px;
            top: -16px;
            clip-path: inset(0 0 55% 0);
          }
        }
        @media (max-width: 620px) {
          .ps-help-small-parker-frame {
            width: 205px;
            height: 136px;
            flex-basis: 205px;
          }
          .ps-help-small-parker-card {
            width: 160px;
            height: 136px;
            border-radius: 22px;
          }
          .ps-help-small-parker-card img {
            width: 220px;
            left: -8px;
            top: -12px;
            clip-path: inset(0 0 54% 0);
          }
        }

        .ps-help-support-visual h2 {
          font-size: 24px;
          line-height: 1.15;
          font-weight: 800;
          margin: 0 0 7px;
        }
        .ps-help-support-visual p {
          font-size: 13px;
          line-height: 1.55;
          margin: 0 auto;
          max-width: 330px;
          opacity: .76;
        }

        .ps-help-shell {
          max-width: 1180px;
          margin: 0 auto;
          padding: 20px 24px 0;
          font-family: 'Poppins', sans-serif;
        }
        .ps-help-topic-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0,1fr));
          gap: 14px;
          scroll-margin-top: 24px;
          margin-bottom: 22px;
        }
        .ps-help-topic-card {
          background: ${C.white};
          border: 1.5px solid ${C.concrete};
          border-radius: 17px;
          padding: 20px 16px;
          min-height: 126px;
          text-align: center;
          cursor: pointer;
          box-shadow: 0 5px 16px rgba(14,27,46,.05);
          transition: transform .15s ease, box-shadow .15s ease, border-color .15s ease;
        }
        .ps-help-topic-card:hover {
          transform: translateY(-2px);
          border-color: ${C.navy};
          box-shadow: 0 9px 22px rgba(14,27,46,.09);
        }
        .ps-help-topic-icon { font-size: 29px; margin-bottom: 9px; }
        .ps-help-topic-title {
          color: ${C.navy};
          font-size: 13.5px;
          line-height: 1.3;
          font-weight: 800;
        }

        .ps-help-guide {
          display: grid;
          grid-template-columns: auto 1fr;
          align-items: center;
          gap: 18px;
          background: ${C.navy};
          border-radius: 18px;
          padding: 18px 24px;
          margin: 0 0 30px;
          color: ${C.white};
        }
        .ps-help-guide > img {
          width: 86px;
          height: 86px;
          object-fit: contain;
        }

        .ps-help-guide strong {
          display: block;
          font-size: 15px;
          margin-bottom: 4px;
        }
        .ps-help-guide span {
          display: block;
          font-size: 13px;
          line-height: 1.6;
          color: rgba(255,255,255,.80);
        }

        .ps-help-category {
          background: rgba(255,255,255,.45);
          border: 1px solid rgba(227,221,201,.9);
          border-radius: 20px;
          padding: 24px;
          margin-bottom: 18px;
          scroll-margin-top: 28px;
        }
        .ps-help-category-head {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-bottom: 18px;
        }
        .ps-help-category-head .icon { font-size: 22px; }
        .ps-help-category-head h2 {
          font-family: 'Poppins', sans-serif;
          font-weight: 800;
          font-size: 23px;
          color: ${C.navy};
          margin: 0;
        }
        .ps-help-group-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0,1fr));
          gap: 18px;
        }
        .ps-help-group {
          min-width: 0;
        }
        .ps-help-group-title {
          font-family: 'Poppins', sans-serif;
          font-weight: 800;
          font-size: 11px;
          color: ${C.amber};
          text-transform: uppercase;
          letter-spacing: .055em;
          margin-bottom: 8px;
        }
        .ps-help-accordion-stack {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .ps-help-category-links {
          display: flex;
          align-items: center;
          gap: 18px;
          flex-wrap: wrap;
          margin-top: 14px;
        }
        .ps-help-text-link {
          background: none;
          border: none;
          padding: 0;
          color: ${C.moss};
          text-decoration: underline;
          font-family: 'Poppins', sans-serif;
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
        }

        .ps-help-search-results {
          max-width: 900px;
          margin: 4px auto 32px;
        }

        .ps-help-bottom-grid {
          display: grid;
          grid-template-columns: 1.15fr .85fr;
          gap: 18px;
          margin: 28px 0 34px;
          align-items: stretch;
        }
        .ps-help-contact-card {
          background: ${C.navy};
          border-radius: 20px;
          padding: 30px;
          color: ${C.white};
          display: flex;
          flex-direction: column;
          justify-content: center;
        }
        .ps-help-contact-card h3 {
          font-family: 'Poppins', sans-serif;
          font-size: 22px;
          line-height: 1.2;
          font-weight: 800;
          margin: 0 0 8px;
        }
        .ps-help-contact-card p {
          font-family: 'Poppins', sans-serif;
          font-size: 13px;
          line-height: 1.65;
          color: rgba(255,255,255,.76);
          margin: 0 0 18px;
          max-width: 650px;
        }
        .ps-help-contact-card button {
          align-self: flex-start;
          background: ${C.amber};
          color: ${C.navy};
          border: 0;
          border-radius: 11px;
          padding: 12px 22px;
          font-family: 'Poppins', sans-serif;
          font-size: 13px;
          font-weight: 800;
          cursor: pointer;
        }
        .ps-help-cta-card {
          background: ${C.white};
          border: 1.5px solid ${C.concrete};
          border-radius: 20px;
          padding: 26px;
          display: flex;
          flex-direction: column;
          justify-content: center;
        }
        .ps-help-cta-card h3 {
          font-family: 'Poppins', sans-serif;
          font-size: 18px;
          font-weight: 800;
          color: ${C.navy};
          margin: 0 0 16px;
          text-align: center;
        }
        .ps-help-cta-actions {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
        }
        .ps-help-cta-actions button {
          border: 0;
          border-radius: 11px;
          padding: 13px 16px;
          font-family: 'Poppins', sans-serif;
          font-size: 13px;
          font-weight: 800;
          cursor: pointer;
        }
        .ps-help-cta-actions .driver { background: ${C.amber}; color: ${C.navy}; }
        .ps-help-cta-actions .host { background: ${C.navy}; color: ${C.white}; }

        @media (max-width: 899px) {
          .ps-help-hero {
            display: block;
            margin: 0 auto;
            max-width: 460px;
            border-radius: 0;
            box-shadow: none;
          }
          .ps-help-hero-copy {
            padding: 30px 24px 26px;
            text-align: center;
          }
          .ps-help-hero h1 { font-size: 23px; margin-bottom: 16px; }
          .ps-help-hero-copy p { display: none; }
          .ps-help-search { padding: 12px 14px; }
          .ps-help-hero-art { display: none; }
          .ps-help-shell { max-width: 460px; padding: 16px 24px 0; }
          .ps-help-topic-grid {
            grid-template-columns: 1fr 1fr;
            gap: 8px;
            margin-bottom: 18px;
          }
          .ps-help-topic-card {
            min-height: 0;
            padding: 16px 10px;
            border: 2px solid ${C.navy};
            box-shadow: none;
          }
          .ps-help-topic-icon { font-size: 25px; margin-bottom: 7px; }
          .ps-help-topic-title { font-size: 12px; }
          .ps-help-guide {
            grid-template-columns: 62px 1fr;
            gap: 10px;
            padding: 10px 12px;
            border-radius: 14px;
            margin-bottom: 20px;
          }
          .ps-help-guide img { width: 62px; height: 72px; }
          .ps-help-guide strong { font-size: 12.5px; }
          .ps-help-guide span { font-size: 11.5px; line-height: 1.45; }
          .ps-help-category {
            background: transparent;
            border: 0;
            border-radius: 0;
            padding: 0;
            margin-bottom: 24px;
          }
          .ps-help-category-head { margin-bottom: 10px; gap: 8px; }
          .ps-help-category-head .icon { font-size: 18px; }
          .ps-help-category-head h2 { font-size: 18px; }
          .ps-help-group-grid { grid-template-columns: 1fr; gap: 12px; }
          .ps-help-category-links { margin-top: 6px; gap: 12px; }
          .ps-help-bottom-grid {
            grid-template-columns: 1fr;
            gap: 16px;
            margin: 24px 0 28px;
          }
          .ps-help-contact-card { padding: 22px 20px; text-align: center; border-radius: 16px; }
          .ps-help-contact-card h3 { font-size: 15px; }
          .ps-help-contact-card p { font-size: 12.5px; }
          .ps-help-contact-card button { align-self: stretch; width: 100%; }
          .ps-help-cta-card { padding: 6px 0 0; border: 0; background: transparent; }
          .ps-help-cta-card h3 { font-size: 15px; margin-bottom: 18px; }
          .ps-help-cta-actions { grid-template-columns: 1fr; }
        }
      `}</style>

      <Header
        tab={tab}
        onTabChange={onTabChange}
        onLogoClick={onLogoClick}
        user={user}
        onShowAuth={onShowAuth}
        onSignOut={onSignOut}
        onHostClick={onHostClick}
        onAboutClick={onAboutClick}
        onTrustClick={onTrustClick}
        onHelpClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      />
      <main id="main-content" tabIndex={-1}>

      <section className="ps-help-hero">
        <div className="ps-help-hero-copy">
          <div className="ps-help-eyebrow">MyParkShare Help Centre</div>
          <h1>How can we help?</h1>
          <p>Find quick answers for Drivers and Hosts, understand payments and accounts, or get guidance on Trust &amp; Safety.</p>
          <div className="ps-help-search">
            <span aria-hidden="true">🔍</span>
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search MyParkShare Help..."
              aria-label="Search MyParkShare Help"
            />
          </div>
        </div>

        <div className="ps-help-hero-art">
          <div className="ps-help-support-visual">
            <div className="ps-help-parker-frame">
              <ResponsiveMascot
                family="william-v3"
                name="ParkShare_William_09_Hand_On_Heart"
                alt="William, the MyParkShare Guide, with his hand on his chest"
                className="ps-mascot-help-hero"
                hero
                sizes="(max-width: 600px) 62vw, 240px"
              />
            </div>
            <h2>Support when you need it.</h2>
            <p>Clear answers, helpful guidance and a direct path to MyParkShare Support when you need a person.</p>
          </div>
        </div>
      </section>

      <div className="ps-help-shell">
        {LEGAL_POLICY_PREVIEW && <section className="ps-help-category" aria-label={LEGAL_POLICY_FINAL_RELEASE ? "Booking policies" : "Proposed booking policies"}>
          <div className="ps-help-category-head"><h2>Parking policies, in one place.</h2></div>
          <p style={{fontSize:13.5,lineHeight:1.75,color:C.muted}}>{LEGAL_POLICY_FINAL_RELEASE
            ? LEGAL_POLICY_PUBLISHED
              ? `Review the policies for guest checkout and hourly, daily, weekly and monthly bookings. Effective ${LEGAL_POLICY_EFFECTIVE_DATE}. Existing reservations keep their accepted terms.`
              : `Final release preview — not yet published. These policies cover guest checkout and hourly, daily, weekly and monthly bookings. Planned effective date: ${LEGAL_POLICY_EFFECTIVE_DATE}, subject to publication. Existing reservations keep their accepted terms.`
            : "Review the proposed policies for guest checkout and hourly, daily, weekly and monthly bookings. These updates are not yet effective; existing reservations keep their accepted terms."}</p>
          <div className="ps-help-category-links">
            <button className="ps-help-text-link" onClick={() => onLegalClick?.("terms")}>Terms of Service →</button>
            <button className="ps-help-text-link" onClick={() => onLegalClick?.("payments")}>Payments and Host Payouts →</button>
            <button className="ps-help-text-link" onClick={() => onLegalClick?.("cancellations")}>Cancellations and Refunds →</button>
            <button className="ps-help-text-link" onClick={() => onLegalClick?.("liability")}>Safety and Liability →</button>
            <button className="ps-help-text-link" onClick={() => onLegalClick?.("privacy")}>Privacy Policy →</button>
          </div>
        </section>}
        {searching ? (
          <div className="ps-help-search-results">
            <p style={{ fontSize: 12.5, color: C.muted, fontWeight: 600, margin: "0 0 12px" }}>
              {searchResults.length} result{searchResults.length !== 1 ? "s" : ""} for "{query}"
            </p>
            {searchResults.length === 0 ? (
              <div style={{ textAlign: "center", padding: "30px 0" }}>
                <p style={{ fontSize: 13.5, color: C.muted, marginBottom: 12 }}>Parker couldn't find an answer for that.</p>
                <button onClick={onContactClick} style={{ background: C.amber, color: C.navy, border: "none", borderRadius: 10, padding: "10px 20px", fontFamily: "'Poppins', sans-serif", fontWeight: 700, fontSize: 12.5, cursor: "pointer" }}>Contact Support</button>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {searchResults.map(item => (
                  <div key={item.key}>
                    <div style={{ fontSize: 10.5, fontWeight: 700, color: C.amber, textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 4, marginLeft: 2 }}>{item.catIcon} {item.catTitle}</div>
                    <HelpAccordionItem q={item.q} a={item.a} isOpen={openKeys.has(item.key)} onToggle={() => toggle(item.key)} />
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            <div id="help-topics" className="ps-help-topic-grid">
              {HELP_DATA.map(cat => (
                <button key={cat.id} className="ps-help-topic-card" onClick={() => scrollTo(cat.id)}>
                  <div className="ps-help-topic-icon">{cat.icon}</div>
                  <div className="ps-help-topic-title">{cat.title}</div>
                </button>
              ))}
            </div>

            <div className="ps-help-guide">
              <div className="ps-help-small-parker-frame">
                <div className="ps-help-small-parker-card">
                <ResponsiveMascot
                  family="william-v3"
                  name="ParkShare_William_16_Need_A_Hand"
                  alt="William, the MyParkShare Guide, ready to help"
                  className="ps-mascot-help-card"
                  sizes="(max-width: 600px) 34vw, 170px"
                />
              </div>
              </div>
              <div>
                <strong>Need a hand?</strong>
                <span>Choose a Help topic, search for a question, or browse the answers below. I’ll help point you in the right direction.</span>
              </div>
            </div>

            {HELP_DATA.map(cat => (
              <section key={cat.id} id={cat.id} className="ps-help-category">
                <div className="ps-help-category-head">
                  <span className="icon">{cat.icon}</span>
                  <h2>{cat.title}</h2>
                </div>

                <div className="ps-help-group-grid">
                  {cat.groups.map((grp, gi) => (
                    <div key={gi} className="ps-help-group">
                      <div className="ps-help-group-title">{grp.sub}</div>
                      <div className="ps-help-accordion-stack">
                        {grp.items.map((item, ii) => {
                          const key = cat.id + "-" + gi + "-" + ii;
                          return <HelpAccordionItem key={key} q={item.q} a={item.a} isOpen={openKeys.has(key)} onToggle={() => toggle(key)} />;
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="ps-help-category-links">
                  {cat.id === "trust" && (
                    <button onClick={onTrustClick} className="ps-help-text-link">Learn More About Trust &amp; Safety →</button>
                  )}
                  <button onClick={() => scrollTo("help-topics")} className="ps-help-text-link">Back to Help topics ↑</button>
                </div>
              </section>
            ))}
          </>
        )}

        <div className="ps-help-bottom-grid">
          <section className="ps-help-contact-card">
            <h3>Still need help?</h3>
            <p>Tell us what happened and include your account information or reservation number where applicable. MyParkShare Support can help you work through the next step.</p>
            <button onClick={onContactClick}>Contact MyParkShare Support</button>
          </section>

          <section className="ps-help-cta-card">
            <h3>Parking should be simple.</h3>
            <div className="ps-help-cta-actions">
              <button className="driver" onClick={onDriverClick}>Find Parking</button>
              <button className="host" onClick={onHostClick}>Become a Host</button>
            </div>
          </section>
        </div>
      </div>

      </main>
      <HomeFooter onLegalClick={onLegalClick} onContactClick={onContactClick} onTrustClick={onTrustClick} onAboutClick={onAboutClick} onHelpClick={() => scrollTo("help-topics")} onHostClick={onHostClick} onDriverClick={onDriverClick} />
    </div>
  );
}

function ContactPage({ tab, onTabChange, onLogoClick, user, onShowAuth, onSignOut, onLegalClick, onContactClick, onTrustClick, onAboutClick, onHelpClick, onHostClick, onDriverClick }) {
  const [form, setForm] = useState({ name: "", email: "", helpType: "", reservationNumber: "", message: "", website: "" });
  const [errors, setErrors] = useState({});
  const [sent, setSent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState("");

  const formElement = useRef(null);
  const validationFocus = useRef(null);
  useEffect(() => {
    const shouldFocus = validationFocus.current;
    validationFocus.current = null;
    if (shouldFocus) formElement.current?.querySelector('[aria-invalid="true"]')?.focus();
  }, [errors]);
  const submissionContext = useRef(null);
  useEffect(() => {
    const context = { active: true, busy: false, complete: false };
    submissionContext.current = context;
    setIsSubmitting(false);
    return () => { context.active = false; };
  }, []);

  const handleChange = (e) => {
    const context = submissionContext.current;
    if (!context?.active || context.busy || context.complete) return;
    const { name, value } = e.target;
    setForm(f => ({ ...f, [name]: value }));
    setErrors(current => ({ ...current, [name]: "" }));
    setSubmissionError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const context = submissionContext.current;
    const current = () => Boolean(context?.active && submissionContext.current === context);
    if (!current() || context.busy || context.complete) return;

    const errs = {};
    if (!form.name.trim()) errs.name = "Please enter your name.";
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errs.email = "Please enter a valid email address.";
    if (!form.helpType) errs.helpType = "Please select what you need help with.";
    if (!form.message.trim()) errs.message = "Please enter a message.";
    setErrors(errs);
    if (Object.keys(errs).length) { validationFocus.current = true; return; }

    context.busy = true;
    setIsSubmitting(true);
    setSubmissionError("");
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const result = await response.json().catch(() => ({}));
      if (!current()) return;
      if (!response.ok) throw new Error(result?.error || "We couldn't send your message right now. Please try again.");
      if (result?.ok !== true) {
        throw new Error("We couldn't confirm whether your message was sent. Please check with MyParkShare Support before sending it again.");
      }
      context.complete = true;
      setSent(true);
    } catch (error) {
      if (current()) setSubmissionError(error?.message || "We couldn't confirm whether your message was sent. Please check with MyParkShare Support before sending it again.");
    } finally {
      context.busy = false;
      if (current()) setIsSubmitting(false);
    }
  };

  const helpTypes = ["Driver", "Host", "Booking", "Payment or Account", "Trust & Safety", "General"];

  return (
    <div className="ps-contact-page" style={{ minHeight: "100vh", background: C.warmWhite }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&display=swap');
        .ps-contact-page, .ps-contact-page * { box-sizing: border-box; }
        .ps-contact-hero { max-width: 1180px; min-height: 390px; margin: 26px auto 0; display: grid; grid-template-columns: 1.08fr .92fr; border-radius: 22px; overflow: hidden; box-shadow: 0 12px 30px rgba(14,27,46,.10); font-family: 'Poppins',sans-serif; }
        .ps-contact-hero-copy { background: ${C.navy}; padding: 54px 48px; display: flex; flex-direction: column; justify-content: center; }
        .ps-contact-eyebrow { color: ${C.amber}; font-size: 11px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; margin-bottom: 11px; }
        .ps-contact-hero h1 { color: ${C.white}; font-size: clamp(34px,4vw,52px); line-height: 1.08; letter-spacing: -.025em; margin: 0 0 16px; }
        .ps-contact-hero p { max-width: 620px; color: rgba(255,255,255,.78); font-size: 15px; line-height: 1.75; margin: 0; }
        .ps-contact-hero-art { background: ${C.amber}; display: flex; align-items: flex-end; justify-content: center; padding: 28px 34px 0; overflow: hidden; }
        .ps-contact-hero-art img { display: block; width: min(100%,370px); max-height: 350px; object-fit: contain; object-position: center bottom; }
        .ps-contact-shell { max-width: 940px; margin: 0 auto; padding: 28px 24px 64px; font-family: 'Poppins',sans-serif; }
        .ps-contact-details { background: ${C.navy}; color: ${C.white}; border-radius: 18px; padding: 24px 28px; margin-bottom: 22px; display: flex; align-items: center; justify-content: space-between; gap: 20px; }
        .ps-contact-details h2 { font-size: 18px; margin: 0 0 6px; }
        .ps-contact-details p { color: rgba(255,255,255,.72); font-size: 12.5px; margin: 0; }
        .ps-contact-business-address { margin-top: 8px; color: rgba(255,255,255,.72); font-size: 12.5px; font-style: normal; line-height: 1.6; white-space: pre-line; overflow-wrap: anywhere; }
        .ps-contact-details a { color: ${C.amber}; font-size: 14px; font-weight: 700; text-decoration: underline; }
        .ps-contact-detail-links { display: flex; flex-direction: column; align-items: flex-end; gap: 8px; }
        .ps-contact-form-card { background: ${C.white}; border: 1.5px solid ${C.concrete}; border-radius: 20px; padding: 30px; box-shadow: 0 8px 24px rgba(14,27,46,.06); }
        .ps-contact-form-card h2 { color: ${C.navy}; font-size: 24px; margin: 0 0 22px; }
        .ps-contact-submit { background: ${C.amber}; color: ${C.navy}; border: 2px solid ${C.navy}; border-radius: 11px; padding: 13px 24px; font: 800 13px 'Poppins',sans-serif; cursor: pointer; }
        .ps-contact-submit:disabled { cursor: not-allowed; opacity: .65; }
        .ps-contact-status { border-radius: 12px; padding: 18px 20px; font-size: 13.5px; line-height: 1.6; }
        .ps-contact-status.success { background: ${C.mossLight}; border: 2px solid ${C.moss}; color: ${C.navy}; }
        .ps-contact-status.error { background: ${C.redLight}; border: 2px solid ${C.red}; color: ${C.red}; margin-bottom: 18px; }
        @media (max-width: 899px) {
          .ps-contact-hero { display: block; margin: 0 auto; max-width: 460px; min-height: 0; border-radius: 0; box-shadow: none; }
          .ps-contact-hero-copy { padding: 34px 24px 30px; text-align: center; }
          .ps-contact-hero h1 { font-size: 27px; }
          .ps-contact-hero p { font-size: 13px; }
          .ps-contact-hero-art { min-height: 250px; padding-top: 18px; }
          .ps-contact-hero-art img { max-height: 250px; width: min(100%,280px); }
          .ps-contact-shell { max-width: 460px; padding: 20px 24px 44px; }
          .ps-contact-details { display: block; padding: 22px 20px; text-align: center; }
          .ps-contact-details a { display: inline-block; margin-top: 14px; }
          .ps-contact-detail-links { align-items: center; margin-top: 14px; gap: 10px; }
          .ps-contact-detail-links a { margin-top: 0; }
          .ps-contact-form-card { padding: 22px 20px; border-radius: 16px; }
          .ps-contact-form-card h2 { font-size: 20px; }
          .ps-contact-submit { width: 100%; }
        }
      `}</style>
      <Header
        tab={tab}
        onTabChange={onTabChange}
        onLogoClick={onLogoClick}
        user={user}
        onShowAuth={onShowAuth}
        onSignOut={onSignOut}
        onHostClick={onHostClick}
        onAboutClick={onAboutClick}
        onTrustClick={onTrustClick}
        onHelpClick={onHelpClick}
      />
      <main id="main-content" tabIndex={-1}>

      <section className="ps-contact-hero">
        <div className="ps-contact-hero-copy">
          <div className="ps-contact-eyebrow">Contact MyParkShare</div>
          <h1>Questions? We’re here to help.</h1>
          <p>Whether you have a question about parking, hosting, your account or an existing reservation, send us a message and we’ll help point you in the right direction.</p>
        </div>
        <div className="ps-contact-hero-art">
          <ResponsiveMascot
            family="william-v3"
            name="ParkShare_William_15_Customer_Service"
            alt="William, the MyParkShare Guide, ready to help with support questions"
            className="ps-mascot-contact-hero"
            hero
            sizes="(max-width: 600px) 68vw, 370px"
          />
        </div>
      </section>

      <div className="ps-contact-shell">
        <section className="ps-contact-details">
          <div>
            <h2>Reach MyParkShare Support</h2>
            <p>For questions about parking, hosting, accounts, payments or reservations.</p>
            {LEGAL_POLICY_PREVIEW && LEGAL_POLICY_FINAL_RELEASE && <p>ESKA Technologies Inc. (MyParkShare platform) GST/HST registration: {PLATFORM_GST_HST_NUMBER}</p>}
            {LEGAL_POLICY_PREVIEW && typeof LEGAL_SUPPLIER_ADDRESS === 'string' && LEGAL_SUPPLIER_ADDRESS.trim() && <address className="ps-contact-business-address" aria-label="Business contact address">{LEGAL_SUPPLIER_ADDRESS}</address>}
          </div>
          {LEGAL_POLICY_PREVIEW ? <div className="ps-contact-detail-links">
            <a href={`mailto:${LEGAL_POLICY_CUSTOMER_SERVICE_EMAIL}`}>{LEGAL_POLICY_CUSTOMER_SERVICE_EMAIL}</a>
            <a href={SUPPORT_PHONE_URI}>{SUPPORT_PHONE}</a>
          </div> : <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>}
        </section>

        <section className="ps-contact-form-card">
          <h2>Send us a message</h2>
          {sent ? (
            <div className="ps-contact-status success" role="status">
              <strong>Thanks, {form.name}.</strong><br />Your message has been sent to MyParkShare Support. We’ll get back to you as soon as we can.
            </div>
          ) : (
            <form ref={formElement} onSubmit={handleSubmit} noValidate>
              {Object.values(errors).some(Boolean) && <div className="ps-form-error-summary" role="alert"><strong>Please correct the following:</strong><ul>{Object.entries(errors).filter(([, message]) => message).map(([field, message]) => <li key={field}>{message}</li>)}</ul></div>}
              {submissionError && <div className="ps-contact-status error" role="alert">{submissionError}</div>}
              <ContactField label="Name" name="name" required value={form.name} onChange={handleChange} error={errors.name} disabled={isSubmitting} />
              <ContactField label="Email" name="email" type="email" required value={form.email} onChange={handleChange} error={errors.email} disabled={isSubmitting} />
              <ContactField label="What can we help with?" name="helpType" required value={form.helpType} onChange={handleChange} options={helpTypes} error={errors.helpType} disabled={isSubmitting} />
              <ContactField label="Reservation number — optional" name="reservationNumber" value={form.reservationNumber} onChange={handleChange} disabled={isSubmitting} />
              <ContactField label="Message" name="message" required value={form.message} onChange={handleChange} textarea error={errors.message} disabled={isSubmitting} />
              <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
                <label>Website<input name="website" value={form.website} onChange={handleChange} tabIndex={-1} autoComplete="off" /></label>
              </div>
              <button type="submit" className="ps-contact-submit" disabled={isSubmitting}>{isSubmitting ? "Sending…" : "Send Message →"}</button>
            </form>
          )}
        </section>
      </div>

      </main>
      <HomeFooter onLegalClick={onLegalClick} onContactClick={() => { window.scrollTo({ top: 0, behavior: "smooth" }); }} onTrustClick={onTrustClick} onAboutClick={onAboutClick} onHelpClick={onHelpClick} onHostClick={onHostClick} onDriverClick={onDriverClick} />
    </div>
  );
}

// ─── Extend Session ───────────────────────────────────────────────────────────
// Opened either from an "Add Additional Time" email link (via ?extend_booking=
// in the URL, handled in App() below) or from an in-app "Add time" action
// wired up the same way. Only needs a bookingId — everything else (listing,
// current end time, price) is looked up server-side in create-extend-session.js,
// same division of responsibility as the original PaymentModal/checkout flow.
// Keep only an anonymous email request across its first sign-in. Every later
// identity change clears it before children render. Context identity also
// rejects old open/close callbacks, including A -> B -> A transitions.
function useExtensionRequest(user) {
  const accountId = user?.id || null;
  const [context, setContext] = useState(() => ({ accountId, bookingId: null }));
  let current = context;
  if (context.accountId !== accountId) {
    current = { accountId, bookingId: context.accountId === null ? context.bookingId : null };
    // This adjusts this component's own state, so React retries the render
    // before committing children with a previous account's request.
    setContext(current);
  }
  const latest = useRef(current);
  latest.current = current;
  const select = useCallback(value => {
    if (latest.current !== current) return;
    const bookingId = validId(value);
    setContext(previous => previous === current && previous.bookingId !== bookingId ? { ...previous, bookingId } : previous);
  }, [current]);
  const isCurrent = useCallback(() => latest.current === current, [current]);
  return { bookingId: current.bookingId, select, isCurrent };
}

function ExtendSessionModal({ bookingId, user, isContextCurrent, onClose }) {
  const [addedHours, setAddedHours] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const attemptContext = useRef(null);
  const {pricePreview,requestId,priceError}=useExtensionPrice({supabase,userId:user?.id,bookingId,addedHours,isContextCurrent});

  useEffect(() => {
    const context = { active: true, busy: false };
    attemptContext.current = context;
    setAddedHours(1); setLoading(false); setError("");
    return () => { context.active = false; };
  }, [user?.id, bookingId, isContextCurrent]);

  const close = () => {
    if (attemptContext.current) attemptContext.current.active = false;
    onClose();
  };

  const options = [
    { hours: 0.5, label: "+30 min" },
    { hours: 1, label: "+1 hr" },
    { hours: 2, label: "+2 hrs" },
    { hours: 4, label: "+4 hrs" },
  ];

  const extend = async () => {
    const context = attemptContext.current;
    const current = () => Boolean(context?.active && attemptContext.current === context && isContextCurrent());
    if (!current() || context.busy || pricePreview?.hours!==addedHours) return;
    context.busy = true;
    const ownerId = user?.id;
    const requestedBookingId = validId(bookingId);
    const requestedHours = addedHours;
    let redirecting = false;
    setError("");
    setLoading(true);
    try {
      if (!ownerId || !requestedBookingId) throw new Error("Please sign in and reopen the booking you want to extend.");
      let { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (!current()) return;
      let session = sessionData?.session;
      if (session?.user?.id && session.user.id !== ownerId) throw new Error("Your account changed. Reopen the booking after signing in.");
      if (sessionError || !session?.access_token) {
        const { data: refreshedData, error: refreshError } = await supabase.auth.refreshSession();
        if (!current()) return;
        if (refreshError) throw refreshError;
        session = refreshedData?.session;
      }
      if (!session?.access_token || session.user?.id !== ownerId) throw new Error("Your account changed or session expired. Please sign in again.");

      // Capture the original booking/duration. Never replay a POST: an
      // already-submitted request may issue a hold even if this UI closes.
      const res = await fetch("/api/create-extend-session", {
        method: "POST",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ bookingId: requestedBookingId, addedHours: requestedHours,expectedTotalCents:pricePreview.totalCents,requestId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!current()) return;
      if (res.status === 401) throw new Error("Your session is invalid or expired. Please sign out and sign in again.");
      if (!res.ok) throw new Error(data?.error || "Couldn't start checkout. Please try again.");
      if (!data?.url && data?.extended!==true) throw new Error("Stripe checkout did not return a payment link.");

      // Recheck storage even before React receives a cross-tab auth update.
      const { data: latestData, error: latestError } = await supabase.auth.getSession();
      if (!current()) return;
      if (latestError || !latestData?.session?.access_token || latestData.session.user?.id !== ownerId) throw new Error("Your account changed. Reopen the booking after signing in.");
      if(data.extended===true){window.location.assign('/?extension_success=1');return;}
      window.location.assign(data.url);
      redirecting = true;
    } catch (err) {
      if (current()) setError(err?.message || "Couldn't start checkout. Please try again.");
    } finally {
      if (!redirecting) context.busy = false;
      if (current() && !redirecting) setLoading(false);
    }
  };

  return (
    <Modal title="Add Additional Time" onClose={close}>
      <p style={{ fontSize: 13, color: C.muted, marginTop: -4, marginBottom: 16 }}>
        Extend your current session using the prices accepted with your booking. Time within a paid price cap may cost $0.
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 18 }}>
        {options.map(opt => (
          <button
            key={opt.hours}
            onClick={() => setAddedHours(opt.hours)}
            disabled={loading}
            style={{
              flex: "1 1 70px", padding: "10px 8px", borderRadius: 8,
              cursor: loading ? "default" : "pointer",
              border: addedHours === opt.hours ? "2px solid " + C.amber : "1.5px solid " + C.concrete,
              background: addedHours === opt.hours ? C.amberLight : C.white,
              fontWeight: 700, fontFamily: "'Poppins', sans-serif", color: C.navy, fontSize: 13,
              opacity: loading ? 0.6 : 1,
            }}
          >
            {opt.label}
          </button>
        ))}
      </div>
      {pricePreview?.hours===addedHours && <p role="status" style={{fontSize:13,fontWeight:700,color:C.navy}}>Additional time: {money(pricePreview.totalCents/100)} CAD, including fees{pricePreview.totalCents===0 ? ' · no payment needed' : ''}.</p>}
      {(error || priceError) && <p style={{ color: C.red, fontSize: 12, marginBottom: 14, lineHeight: 1.4 }}>{error || priceError}</p>}
      <Btn variant="amber" full onClick={extend} disabled={loading || pricePreview?.hours!==addedHours}>
        {loading ? "Confirming additional time…" : pricePreview?.totalCents===0 ? "Confirm additional time →" : "Extend & pay →"}
      </Btn>
    </Modal>
  );
}

function CheckoutCancellation({ holdId, user, extension = false }) {
  const [message, setMessage] = useState("");
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!holdId || !user?.id) return;
    let active = true;
    const controller = new AbortController();
    setFailed(false);
    setMessage("Checking your unpaid checkout hold…");
    const release = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        if (!active) return;
        if (error || !session?.access_token || session.user?.id !== user.id) throw new Error("Sign in again to release your unpaid checkout hold.");
        const response = await fetch(extension ? "/api/cancel-extension-checkout" : "/api/cancel-booking-checkout", {
          method: "POST", cache: "no-store", signal: controller.signal,
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify({ holdId }),
        });
        const data = await response.json();
        if (!active) return;
        if (!response.ok || !["released", "not_found"].includes(data?.status)) throw new Error("Couldn't verify cancellation. Check My Bookings and Transactions before trying again.");
        setMessage(data.status === "released"
          ? "Your unpaid checkout was cancelled and its temporary spot hold was released."
          : "No active checkout hold was found for this account. Check My Bookings and Transactions for the current status.");
        window.dispatchEvent(new Event("parkshare:availability-changed"));
      } catch (error) {
        if (!active) return;
        setFailed(true);
        setMessage(error.message || "Couldn't verify checkout cancellation. Check your booking status.");
      }
    };
    release();
    return () => { active = false; controller.abort(); };
  }, [holdId, user?.id, retry, extension]);
  if (!holdId) return null;
  return <div role="status" style={{ padding: "12px 16px", color: C.navy, background: C.amberLight, fontSize: 13 }}>
    {user ? message : "Sign in to release your unpaid checkout hold. Otherwise it expires automatically within 30 minutes of starting checkout."}
    {failed && <button type="button" onClick={() => setRetry(value => value + 1)} style={{ marginLeft: 12 }}>Retry cancellation</button>}
  </div>;
}

// Return URLs describe navigation, not a verified payment/fulfilment result.
// Only authenticated booking, transaction and payout views establish status.
function CheckoutReturnNotice({ kind, onDismiss }) {
  const notices = {
    "booking-return": {
      title: "Check your booking status",
      message: "Returning from checkout does not confirm your booking. Check My Bookings for the reservation. If it is still processing, refresh bookings shortly. Check Transactions before trying another payment.",
      links: [["/my-bookings", "Refresh bookings"], ["/transactions", "View transactions"]],
    },
    "booking-exit": {
      title: "You left booking checkout",
      message: "This page cannot confirm whether a charge was made. Check My Bookings and Transactions before starting checkout again.",
      links: [["/my-bookings", "View bookings"], ["/transactions", "View transactions"]],
    },
    "extension-return": {
      title: "Check your additional time",
      message: "Additional time is confirmed when the updated end time appears in My Bookings. If it is still processing, refresh bookings shortly. Check Transactions before trying another payment.",
      links: [["/my-bookings", "Refresh bookings"], ["/transactions", "View transactions"]],
    },
    "extension-exit": {
      title: "You left additional-time checkout",
      message: "This page cannot confirm whether a charge was made or time was added. Check your booking end time and Transactions before trying again.",
      links: [["/my-bookings", "View bookings"], ["/transactions", "View transactions"]],
    },
    "connect-return": {
      title: "Check your payout setup",
      message: "Returning from Stripe does not confirm that setup is complete. Check the payout status in your Host Dashboard and finish any remaining steps there.",
      links: [["/host-dashboard", "Refresh payout status"]],
    },
    "connect-refresh": {
      title: "Review your payout setup",
      message: "Check your current payout status in your Host Dashboard. If setup is incomplete, use the setup button there to continue with Stripe.",
      links: [["/host-dashboard", "Refresh payout status"]],
    },
  };
  const notice = Object.hasOwn(notices, kind) ? notices[kind] : null;
  if (!notice) return null;
  return (
    <div role="status" style={{ background: C.amberLight, borderBottom: "1px solid " + C.amber, color: C.navy, fontFamily: "'Poppins', sans-serif", fontSize: 13, padding: "12px 16px", display: "flex", justifyContent: "center", alignItems: "flex-start", gap: 12 }}>
      <div style={{ maxWidth: 800 }}>
        <strong>{notice.title}</strong>
        <p style={{ margin: "5px 0 8px", lineHeight: 1.5 }}>{notice.message}</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 18px" }}>
          {notice.links.map(([href, label]) => <a key={href} href={href} style={{ color: C.navy, fontWeight: 700 }}>{label}</a>)}
        </div>
      </div>
      <button type="button" aria-label="Dismiss checkout return notice" onClick={onDismiss} style={{ background: "none", border: "none", color: C.navy, fontWeight: 700, cursor: "pointer", minWidth: 32, minHeight: 32 }}>✕</button>
    </div>
  );
}

// Retain only the immutable fields needed by the chooser and map apps.
function navigationDestination(listing) {
  if (!listing || typeof listing !== "object") return null;
  return { id: listing.id, title: listing.title, address: listing.address, lat: listing.lat, lng: listing.lng,
    ...(listing.locationPrecision === "approximate" ? { locationPrecision: "approximate" } : {}) };
}

function useParkingNavigation(user, preferredProvider, onPreferredProvider) {
  const accountId = user?.id || null;
  const [context, setContext] = useState(() => ({ accountId, request: null, revision: 0 }));
  let current = context;
  if (context.accountId !== accountId) {
    current = { accountId, request: null, revision: context.revision + 1 };
    // Adjust this component's own state before committing children with a
    // previous identity's destination. Anonymous previews are cleared too.
    setContext(current);
  }
  const latest = useRef(current);
  latest.current = current;
  const replace = useCallback(request => {
    if (latest.current !== current) return false;
    const next = { ...current, request, revision: current.revision + 1 };
    // Invalidate old callbacks immediately, including two clicks before the
    // next render, an old chooser close, and a queued provider selection.
    latest.current = next;
    setContext(next);
    return true;
  }, [current]);
  const show = useCallback((listing, mode) => {
    const destination = navigationDestination(listing);
    return destination ? replace({ listing: destination, mode }) : false;
  }, [replace]);
  const preview = useCallback(listing => show(listing, "preview"), [show]);
  const changeApp = useCallback(listing => show(listing, "navigate"), [show]);
  const navigate = useCallback(listing => {
    if (latest.current !== current) return false;
    const destination = navigationDestination(listing);
    if (!destination) return false;
    if (!hasNavigationDestination(destination)) return replace({ listing: destination, mode: "navigate" });
    const available = getAvailableNavigationProviders().some(provider => provider.id === preferredProvider);
    if (preferredProvider && available) {
      if (!replace(null)) return false;
      return openNavigation(destination, preferredProvider);
    }
    return replace({ listing: destination, mode: "navigate" });
  }, [current, preferredProvider, replace]);
  const choose = useCallback(provider => {
    if (latest.current !== current || !current.request?.listing) return false;
    if (!getAvailableNavigationProviders().some(option => option.id === provider)) return false;
    const destination = current.request.listing;
    if (!hasNavigationDestination(destination)) return false;
    if (!replace(null)) return false;
    savePreferredNavigationProvider(provider);
    onPreferredProvider(provider);
    return openNavigation(destination, provider);
  }, [current, replace, onPreferredProvider]);
  const close = useCallback(() => replace(null), [replace]);
  // Browser Back/Forward is a trusted global clear, registered once. It must
  // always close the latest request, rather than an initial-render closure.
  const clear = useCallback(() => {
    const next = { ...latest.current, request: null, revision: latest.current.revision + 1 };
    latest.current = next;
    setContext(next);
  }, []);
  return { request: current.request, requestKey: current.revision, preview, navigate, changeApp, choose, close, clear };
}

// ─── App ──────────────────────────────────────────────────────────────────────
export default function App() {
  const entryLocation = typeof window === "undefined" ? {pathname: "/", search: ""} : window.location;
  const initialRouteRef = useRef(getRouteFromPath(entryLocation.pathname));
  const [screen, setScreen] = useState(initialRouteRef.current.screen);
  const [tab, setTab] = useState(initialRouteRef.current.tab || "Browse");
  const [legalSection, setLegalSection] = useState(initialRouteRef.current.anchor || "terms");
  const [messageThreadState, setMessageThreadState] = useState(null);
  const [messageBookingId, setMessageBookingId] = useState(() => parseMessageBookingId(entryLocation.search));
  const [user, setUser] = useState(null);
  const [signOutNotice, setSignOutNotice] = useState(null);
  const [showRefundManager, setShowRefundManager] = useState(false);
  const openRefundManager = () => setShowRefundManager(true);
  useEffect(() => setShowRefundManager(false), [user?.id]);
  const signOutAttempt = useRef(null);
  const signOutAccount = useRef(user?.id || null);
  signOutAccount.current = user?.id || null;
  useEffect(() => {
    setSignOutNotice(notice => notice && user?.id && notice.accountId !== user.id ? null : notice);
    const attempt = signOutAttempt.current;
    if (attempt && user?.id && user.id !== attempt.accountId) {
      attempt.active = false; signOutAttempt.current = null; setSignOutNotice(null);
    }
  }, [user?.id]);
  useEffect(() => () => {
    if (signOutAttempt.current) signOutAttempt.current.active = false;
    signOutAttempt.current = null;
  }, []);
  const messageScope = useMemo(() => ({accountId: user?.id || null}), [user?.id]);
  const messageScopeRef = useRef(messageScope);
  messageScopeRef.current = messageScope;
  const setMessageThread = useCallback(listing => {
    if (messageScopeRef.current !== messageScope) return;
    setMessageThreadState(listing ? {scope: messageScope, listing} : null);
  }, [messageScope]);
  useEffect(() => { setMessageThreadState(current => current?.scope === messageScope ? current : null); }, [messageScope]);
  const messageThread = messageThreadState?.scope === messageScope ? messageThreadState.listing : null;
  const [showAuth, setShowAuth] = useState(false);
  const [authInitialScreen, setAuthInitialScreen] = useState("landing");
  const [hostOnboardingAccount, setHostOnboardingAccount] = useState(null);
  const [hostAuthIntent, setHostAuthIntent] = useState(false);
  const [authRecoveryRevision, setAuthRecoveryRevision] = useState(0);
  const [authRecoveryAccountId, setAuthRecoveryAccountId] = useState(null);
  const [authRecoveryCompletedRevision, setAuthRecoveryCompletedRevision] = useState(0);
  const [browseKey, setBrowseKey] = useState(0);
  const [checkoutBanner, setCheckoutBanner] = useState(null); // unverified booking/extension return notice
  // Capture before the navigation-only return handler removes query flags.
  const [checkoutHoldToCancel] = useState(() => cancelledCheckoutHold(entryLocation.search));
  const [extensionHoldToCancel] = useState(() => cancelledExtensionCheckoutHold(entryLocation.search));
  const [connectBanner, setConnectBanner] = useState(null); // unverified payout setup return notice
  const { bookingId: extendBookingId, select: setExtendBookingId, isCurrent: isExtensionContextCurrent } = useExtensionRequest(user);
  const [viewBookingId, setViewBookingId] = useState(null); // set when arriving via a "View My Reservation" email link
  const [browseAutoFocus, setBrowseAutoFocus] = useState(false);
  const [browseAutoLocate, setBrowseAutoLocate] = useState(false);
  const [browseInitialLocation, setBrowseInitialLocation] = useState(null);
  const [browseInitialQuery, setBrowseInitialQuery] = useState("");
  const [browseInitialEvent, setBrowseInitialEvent] = useState(null);
  const [browseInitialRestaurant, setBrowseInitialRestaurant] = useState(null);
  const [preferredNavigationProvider, setPreferredNavigationProvider] = useState(() => getPreferredNavigationProvider());
  const { request: navigationRequest, requestKey: navigationRequestKey, preview: previewParkingRoute, navigate: navigateToParking, changeApp: changeNavigationApp, choose: chooseNavigationProvider, close: closeNavigationRequest, clear: clearNavigationRequest } = useParkingNavigation(user, preferredNavigationProvider, setPreferredNavigationProvider);
  const navigationAnchorRef = useRef(initialRouteRef.current.anchor || null);

  const moveToRoute = (nextScreen, nextTab = tab, anchor = null, { replace = false } = {}) => {
    const route = getRouteForState(nextScreen, nextTab, anchor);
    const method = replace ? "replaceState" : "pushState";
    if (route.path && (window.location.pathname !== route.path || replace)) {
      window.history[method]({ parkShareRoute: true }, "", route.path);
    }
    navigationAnchorRef.current = route.anchor || anchor;
    setScreen(route.screen);
    setTab(route.tab || nextTab || "Browse");
    if (route.screen === "legal") setLegalSection(route.anchor || "terms");
  };

  // Restore the selected ParkShare page when the browser Back/Forward buttons
  // are used. The URL is the source of truth for these history transitions.
  useEffect(() => {
    const handlePopState = () => {
      const route = getRouteFromPath(window.location.pathname);
      navigationAnchorRef.current = route.anchor || null;
      setScreen(route.screen);
      setTab(route.tab || "Browse");
      setLegalSection(route.anchor || "terms");
      setMessageThread(null);
      setMessageBookingId(parseMessageBookingId(window.location.search));
      clearNavigationRequest();
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Keep titles, descriptions, canonical URLs and indexing rules aligned with
  // the visible page. Authenticated account screens must never be indexed.
  useEffect(() => {
    updateRouteMetadata(getRouteForState(screen, tab, legalSection));
  }, [screen, tab, legalSection]);

  // This is a single-page app, so changing screens does not trigger the
  // browser's normal new-page scroll reset. Restore that expected behaviour
  // after every screen/tab transition, while still supporting deliberate
  // deep links such as the footer's Privacy Policy button.
  useEffect(() => {
    const anchor = navigationAnchorRef.current;
    navigationAnchorRef.current = null;
    const frame = window.requestAnimationFrame(() => {
      if (anchor) {
        document.getElementById(anchor)?.scrollIntoView({ block: "start" });
      } else {
        window.scrollTo({ top: 0, left: 0, behavior: "auto" });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [screen, tab, legalSection]);

  // Detect returning from Stripe's hosted checkout page and show a banner,
  // then strip the query params so refreshing doesn't re-show it.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (parseMessageBookingId(window.location.search)) {
      setScreen("app");
      setTab("Browse");
    } else if (params.get("legal")) {
      const section = ["terms", "privacy", "payments", "liability", "cancellations"].includes(params.get("legal")) ? params.get("legal") : "terms";
      navigationAnchorRef.current = section;
      setLegalSection(section);
      setScreen("legal");
      window.history.replaceState({ parkShareRoute: true }, "", getRouteForState("legal", "Browse", section).path);
    } else if (params.has("booking_success")) {
      setCheckoutBanner("booking-return");
      setScreen("app");
      setTab("My Bookings");
      window.history.replaceState({ parkShareRoute: true }, "", "/my-bookings");
    } else if (params.has("booking_cancelled")) {
      setCheckoutBanner("booking-exit");
      setScreen("app");
      setTab("Browse");
      window.history.replaceState({ parkShareRoute: true }, "", "/parking");
    } else if (params.has("extension_success")) {
      setCheckoutBanner("extension-return");
      setScreen("app");
      setTab("My Bookings");
      window.history.replaceState({ parkShareRoute: true }, "", "/my-bookings");
    } else if (params.has("extension_cancelled")) {
      setCheckoutBanner("extension-exit");
      setScreen("app");
      setTab("My Bookings");
      window.history.replaceState({ parkShareRoute: true }, "", "/my-bookings");
    } else if (params.get("stripe_onboarding") === "return") {
      // Stripe's account_onboarding return_url (set in api/connect-onboarding.js)
      // is a navigation return, not proof that setup finished. The Host
      // Dashboard checks the authenticated account through connect-status.
      setConnectBanner("connect-return");
      setScreen("app");
      setTab("Host Dashboard");
      window.history.replaceState({ parkShareRoute: true }, "", "/host-dashboard");
    } else if (params.get("stripe_onboarding") === "refresh") {
      // Stripe's refresh_url is a hint to review setup; the URL alone
      // cannot establish whether a link expired or setup is incomplete.
      setConnectBanner("connect-refresh");
      setScreen("app");
      setTab("Host Dashboard");
      window.history.replaceState({ parkShareRoute: true }, "", "/host-dashboard");
    } else if (params.get("extend_booking")) {
      // Arrived via the "Add Additional Time" link in a reminder email
      // (see EXTEND_URL in send-reminders.js / _email.js). Opens the modal
      // directly rather than routing through "My Bookings," since the
      // renter is coming from a specific email about a specific booking.
      setExtendBookingId(params.get("extend_booking"));
      window.history.replaceState({ parkShareRoute: true }, "", window.location.pathname);
    } else if (params.get("view_booking")) {
      // Arrived via "View My Reservation" (MANAGE_RESERVATION_URL) in a
      // confirmation/reminder email. Unlike extend_booking, there's no
      // dedicated single-booking page — this app doesn't have per-booking
      // routes — so it lands on "My Bookings" and scrolls to/highlights
      // the specific booking instead of just dropping them on the
      // unfiltered list to go find it themselves.
      setTab("My Bookings");
      setScreen("app");
      setViewBookingId(params.get("view_booking"));
      window.history.replaceState({ parkShareRoute: true }, "", "/my-bookings");
    }
  }, []);

  const handleAuth = (u) => {
    setUser(u);
    if (hostAuthIntent && (screen === "host" || screen === "host-calculator")) {
      if (u.role === "host") moveToRoute("app", "List Your Driveway");
      else setHostOnboardingAccount(u);
      return;
    }
    if (messageBookingId) {
      setScreen("app");
      setTab("Browse");
      return;
    }
    const requestedRoute = getRouteForState(screen, tab, legalSection);
    // Signing in from the parking detail must not reset the selected
    // driveway/spot/schedule or navigate away before checkout.
    if (screen === "app" && (tab === "Browse" || requestedRoute.private)) return;
    moveToRoute("app", u.role === "host" ? "Host Dashboard" : (u.profileComplete ? "Browse" : "Profile"));
  };

  const handleSignOut = async () => {
    if (!user?.id || signOutAccount.current !== user.id || signOutAttempt.current) return;
    const attempt = { accountId:user.id, active:true };
    signOutAttempt.current = attempt;
    const current = () => attempt.active && signOutAttempt.current === attempt && (!signOutAccount.current || signOutAccount.current === attempt.accountId);
    const readSession = async () => {
      const result = await supabase.auth.getSession();
      if (result?.error || !result?.data || !("session" in result.data)) throw new Error("Session unavailable");
      const session = result.data.session;
      if (session !== null && (typeof session?.user?.id !== "string" || !session.user.id.trim())) throw new Error("Session unavailable");
      return session;
    };
    const accountChanged = () => setSignOutNotice({accountId:attempt.accountId,kind:"error",message:"Your account changed. Refresh this page before signing out.",canRetry:false});
    setSignOutNotice({accountId:attempt.accountId,kind:"pending",message:"Signing out…"});
    let submitted = false;
    try {
      let session = await readSession();
      if (!current()) return;
      if (session && session.user.id !== attempt.accountId) { accountChanged(); return; }
      if (session) {
        submitted = true;
        // Preserve the existing SDK/global scope; never erase shared storage
        // ourselves or turn a failed revocation into a successful sign-out.
        const result = await supabase.auth.signOut();
        if (!current()) return;
        if (!result || result.error) throw new Error("Sign-out unavailable");
        session = await readSession();
        if (!current()) return;
        if (session && session.user.id !== attempt.accountId) { accountChanged(); return; }
        if (session) throw new Error("Session still active");
      }
      setSignOutNotice(null);
      setUser(null);
      setCheckoutBanner(null);
      setConnectBanner(null);
      setMessageThread(null);
      setMessageBookingId(null);
      moveToRoute("app", "Browse");
    } catch {
      if (!current()) return;
      let session;
      try { session = await readSession(); } catch { /* An unreadable session is not proof of sign-out. */ }
      if (!current()) return;
      if (session && session.user.id !== attempt.accountId) { accountChanged(); return; }
      const removed = submitted && session === null;
      setSignOutNotice({accountId:attempt.accountId,kind:"error",showSignedOut:!session,
        canRetry:Boolean(session),message:removed
          ? "You're signed out on this browser, but sign-out on other devices could not be confirmed."
          : session ? "We couldn't sign you out. Please try again."
          : "We couldn't confirm sign-out. Refresh this page and check your account before trying again."});
    } finally {
      if (signOutAttempt.current === attempt) signOutAttempt.current = null;
    }
  };

  // INITIAL_SESSION restores the saved session. SIGNED_IN / SIGNED_OUT
  // also arrive across tabs. Defer Supabase reads outside the auth callback
  // to avoid client deadlocks, and invalidate stale profile queries.
  useEffect(() => createAuthSessionSynchronizer({
    client: supabase,
    buildUser: buildAppUser,
    onUser: (nextUser) => setUser(nextUser),
    onRecovery: ({ accountId }) => {
      // A mounted dialog owns its screen and pending requests. Replace it
      // for every recovery event, including another link opened during recovery.
      setAuthRecoveryRevision(revision => revision + 1);
      setAuthRecoveryAccountId(accountId);
      setHostAuthIntent(false);
      setHostOnboardingAccount(null);
      setAuthInitialScreen("recovery");
      setShowAuth(true);
    },
    onProfileUnavailable: () => console.warn("[auth] Profile unavailable after cross-tab session update"),
  }), [authRecoveryCompletedRevision]);

  const navigateToScreen = (nextScreen, anchor = null) => {
    setMessageBookingId(null);
    setMessageThread(null);
    const nextRoute = getRouteForState(nextScreen, tab, anchor);
    if (screen === nextScreen && window.location.pathname === nextRoute.path) {
      const target = anchor ? document.getElementById(anchor) : null;
      if (target) target.scrollIntoView({ block: "start" });
      else window.scrollTo({ top: 0, left: 0, behavior: "auto" });
      navigationAnchorRef.current = null;
      return;
    }
    moveToRoute(nextScreen, tab, anchor);
  };

  const goHome = () => {
    setMessageBookingId(null);
    setMessageThread(null);
    navigationAnchorRef.current = null;
    if (screen === "landing") window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    moveToRoute("landing", "Browse");
    setBrowseKey(k => k + 1);
  };
  const openLegal = (section = "terms") => navigateToScreen("legal", section);
  const openContact = () => navigateToScreen("contact");
  const openTrust = () => navigateToScreen("trust");
  const openHost = () => navigateToScreen("host");
  const openDriver = () => navigateToScreen("driver");
  const openAbout = () => navigateToScreen("about");
  const openHelp = () => navigateToScreen("help");
  // Shared by both the landing page's header and the main app header — tapping
  // any nav tab always exits landing mode (harmless no-op if already in the app).
  const changeTab = (t) => { navigationAnchorRef.current = null; setMessageBookingId(null); setMessageThread(null); moveToRoute("app", t, null, { replace: Boolean(messageBookingId) }); };

  const closeEmailListing = () => {
    setMessageBookingId(null);
    setMessageThread(null);
    moveToRoute("app", "Browse", null, { replace: true });
  };

  const requireHost = (content) => {
    if (user?.role === "host") return content;
    return (
      <div role="alert" style={{ padding: "60px 24px", textAlign: "center", fontFamily: "'Poppins', sans-serif", maxWidth: 580, margin: "0 auto" }}>
        <h3 style={{ color: C.navy, fontSize: 20 }}>Host account required</h3>
        <p style={{ color: C.muted, fontSize: 14, lineHeight: 1.6 }}>
          Only registered Hosts can list driveways, manage Host bookings or access Host transactions.
          {user ? " Your current account is a Driver account." : " Please register or sign in as a Host."}
        </p>
        <button type="button" onClick={() => user ? changeTab("Browse") : setShowAuth(true)}
          style={{ background: C.amber, color: C.navy, border: "none", borderRadius: 12, padding: "12px 22px", cursor: "pointer", fontWeight: 700 }}>
          {user ? "Return to parking search" : "Sign in / Join free"}
        </button>
      </div>
    );
  };

  const requireDriver = (content) => {
    if (user?.role === "driver") return content;
    return (
      <div role="alert" style={{ padding: "60px 24px", textAlign: "center", color: C.navy }}>
        <h3>{user ? "Driver account required" : "Sign in required"}</h3>
        <p>{user ? "Vehicle profiles are available to Driver accounts." : "Sign in to view and manage your profile and vehicle details."}</p>
        <button type="button" onClick={() => {
          if (user) { changeTab("Host Dashboard"); return; }
          setAuthInitialScreen("signin");
          setShowAuth(true);
        }}
          style={{ background: C.amber, color: C.navy, border: "none", borderRadius: 12, padding: "12px 22px", cursor: "pointer", fontWeight: 700 }}>
          {user ? "Return to Host Dashboard" : "Sign in"}
        </button>
      </div>
    );
  };

  const requireAuth = (content, msg) => {
    if (!user) return (
      <div style={{ padding: "60px 24px", textAlign: "center", fontFamily: "'Poppins', sans-serif" }}>
        <div style={{ display: "flex", justifyContent: "center" }}>
          <img src={PARKER.welcome} alt="Parker waving hello" style={{ height: 100, width: "auto", marginBottom: 10 }} />
        </div>
        <h3 style={{ fontFamily: "'Poppins', sans-serif", color: C.navy, fontSize: 20, marginBottom: 8 }}>Sign in required</h3>
        <p style={{ color: C.muted, fontSize: 14, marginBottom: 24 }}>{msg || "You need an account to access this."}</p>
        <button onClick={() => setShowAuth(true)} style={{ background: C.amber, color: C.navy, border: "none", borderRadius: 12, padding: "12px 28px", fontSize: 14, fontWeight: 700, cursor: "pointer" }}>Sign in / Join free</button>
      </div>
    );
    return content;
  };

  // Landing-page actions route straight into the real app logic —
  // no duplicated search/geolocation code, just a different entry point.
  const enterApp = (nextTab) => { navigationAnchorRef.current = null; moveToRoute("app", nextTab || tab); };
  const handleLandingSearch = (suggestion, typedQuery) => {
    setBrowseAutoLocate(false);
    setBrowseInitialEvent(null);
    setBrowseInitialRestaurant(null);
    if (suggestion) {
      // A specific address was picked from the landing page's autocomplete —
      // carry its exact coordinates into the Browse map.
      setBrowseInitialLocation({ lat: suggestion.lat, lng: suggestion.lng });
      setBrowseInitialQuery(suggestion.short);
      setBrowseAutoFocus(false);
    } else {
      // No suggestion picked — just carry over whatever text was typed, if any.
      setBrowseInitialLocation(null);
      setBrowseInitialQuery(typedQuery || "");
      setBrowseAutoFocus(!typedQuery);
    }
    enterApp("Browse");
  };
  const handleLandingLocation = () => {
    setBrowseAutoFocus(false);
    setBrowseAutoLocate(true);
    setBrowseInitialEvent(null);
    setBrowseInitialRestaurant(null);
    enterApp("Browse");
  };
  const handleDiscoverFindParking = ({ type, destination, location, query }) => {
    setBrowseAutoFocus(false);
    setBrowseAutoLocate(false);
    setBrowseInitialLocation(location);
    setBrowseInitialQuery(query || destination?.name || "");
    setBrowseInitialEvent(type === "event" ? destination : null);
    setBrowseInitialRestaurant(type === "restaurant" ? destination : null);
    setBrowseKey(key => key + 1);
    enterApp("Browse");
  };
  // Keep the Host destination through signup/sign-in; Drivers explicitly
  // choose an account handoff before leaving their current session.
  const openHostAuth = (initialScreen = "signup") => {
    setHostOnboardingAccount(null);
    setHostAuthIntent(true);
    setAuthInitialScreen(initialScreen);
    setAuthRecoveryRevision(revision => revision + 1);
    setShowAuth(true);
  };
  const handleHostGetStarted = () => {
    if (!user) { openHostAuth(); return; }
    if (user.role !== "host") { setHostOnboardingAccount(user); return; }
    enterApp("List Your Driveway");
  };
  // Driver page CTA: Browse doesn't require sign-in, so this can go straight in.
  const handleFindParking = () => {
    setBrowseAutoFocus(false);
    setBrowseAutoLocate(false);
    setBrowseInitialLocation(null);
    setBrowseInitialQuery("");
    setBrowseInitialEvent(null);
    setBrowseInitialRestaurant(null);
    setBrowseKey(key => key + 1);
    enterApp("Browse");
  };
  const driverProfileCompletion = user?.role === "driver" ? getDriverProfileCompletion(user) : null;

  return (
    <>
      {/* Sign-out feedback */}
      {signOutNotice && (signOutNotice.accountId === user?.id || !user && signOutNotice.showSignedOut) && (
        <div role={signOutNotice.kind === "error" ? "alert" : "status"} aria-live={signOutNotice.kind === "error" ? "assertive" : "polite"} style={{position:"fixed",bottom:16,left:16,right:16,zIndex:12000,maxWidth:560,margin:"0 auto",padding:16,borderRadius:12,background:C.navy,color:C.white,boxShadow:"0 4px 24px rgba(0,0,0,0.25)",fontSize:13,lineHeight:1.5}}>
          <div>{signOutNotice.message}</div>
          {signOutNotice.kind === "error" && <div style={{display:"flex",flexWrap:"wrap",gap:8,marginTop:10}}>
            {signOutNotice.canRetry && user?.id === signOutNotice.accountId && <button type="button" onClick={handleSignOut} style={{minHeight:44,padding:"8px 14px",border:0,borderRadius:8,background:C.amber,color:C.navy,fontWeight:700,cursor:"pointer"}}>Retry sign out</button>}
            <button type="button" onClick={() => setSignOutNotice(null)} style={{minHeight:44,padding:"8px 14px",border:"1px solid rgba(255,255,255,0.5)",borderRadius:8,background:"transparent",color:C.white,cursor:"pointer"}}>Dismiss</button>
          </div>}
        </div>
      )}
      {/* End sign-out feedback */}
      {showRefundManager && user && (user.role === "host" || user.isParkShareStaff) && <Modal title="Refund management" onClose={() => setShowRefundManager(false)}><React.Suspense fallback={<p role="status">Loading refund management…</p>}><RefundManager key={user.id} user={user} client={supabase}/></React.Suspense></Modal>}
      {screen === "not-found" ? <NotFoundPage /> : screen === "landing" ? (
        <LandingPage
          onSearchAddress={handleLandingSearch}
          onUseLocation={handleLandingLocation}
          tab={tab}
          onTabChange={changeTab}
          onLogoClick={goHome}
          user={user}
          onShowAuth={() => setShowAuth(true)}
          onSignOut={handleSignOut}
          onLegalClick={openLegal}
          onContactClick={openContact}
          onTrustClick={openTrust}
          onHostClick={openHost}
          onDriverClick={openDriver}
          onAboutClick={openAbout}
          onHelpClick={openHelp}
        />
      ) : screen === "legal" ? (
        <LegalPage
          section={legalSection}
          onLegalClick={openLegal}
          tab={tab}
          onTabChange={changeTab}
          onLogoClick={goHome}
          user={user}
          onShowAuth={() => setShowAuth(true)}
          onSignOut={handleSignOut}
          onContactClick={openContact}
          onTrustClick={openTrust}
          onAboutClick={openAbout}
          onHelpClick={openHelp}
          onHostClick={openHost}
          onDriverClick={openDriver}
        />
      ) : screen === "trust" ? (
        <TrustPage
          tab={tab}
          onTabChange={changeTab}
          onLogoClick={goHome}
          user={user}
          onShowAuth={() => setShowAuth(true)}
          onSignOut={handleSignOut}
          onLegalClick={openLegal}
          onContactClick={openContact}
          onAboutClick={openAbout}
          onHostClick={openHost}
          onDriverClick={openDriver}
          onHelpClick={openHelp}
        />
      ) : screen === "about" ? (
        <AboutPage
          tab={tab}
          onTabChange={changeTab}
          onLogoClick={goHome}
          user={user}
          onShowAuth={() => setShowAuth(true)}
          onSignOut={handleSignOut}
          onLegalClick={openLegal}
          onContactClick={openContact}
          onTrustClick={openTrust}
          onHostClick={openHost}
          onDriverClick={openDriver}
          onHelpClick={openHelp}
        />
      ) : screen === "help" ? (
        <HelpPage
          tab={tab}
          onTabChange={changeTab}
          onLogoClick={goHome}
          user={user}
          onShowAuth={() => setShowAuth(true)}
          onSignOut={handleSignOut}
          onLegalClick={openLegal}
          onContactClick={openContact}
          onTrustClick={openTrust}
          onAboutClick={openAbout}
          onHostClick={openHost}
          onDriverClick={openDriver}
        />
      ) : screen === "host-calculator" ? (
        <HostCalculatorPage
          tab={tab}
          onTabChange={changeTab}
          user={user}
          onShowAuth={() => setShowAuth(true)}
          onSignOut={handleSignOut}
          onLogoClick={goHome}
          onHostClick={openHost}
          onGetStarted={handleHostGetStarted}
          onLegalClick={openLegal}
          onContactClick={openContact}
          onTrustClick={openTrust}
          onAboutClick={openAbout}
          onHelpClick={openHelp}
          onDriverClick={openDriver}
        />
      ) : screen === "host" ? (
        <HostPage
          tab={tab}
          onTabChange={changeTab}
          onLogoClick={goHome}
          user={user}
          onShowAuth={() => setShowAuth(true)}
          onSignOut={handleSignOut}
          onLegalClick={openLegal}
          onContactClick={openContact}
          onTrustClick={openTrust}
          onGetStarted={handleHostGetStarted}
          onAboutClick={openAbout}
          onHelpClick={openHelp}
          onHostClick={openHost}
          onDriverClick={openDriver}
        />
      ) : screen === "driver" ? (
        <DriverPage
          tab={tab}
          onTabChange={changeTab}
          onLogoClick={goHome}
          user={user}
          onShowAuth={() => setShowAuth(true)}
          onSignOut={handleSignOut}
          onLegalClick={openLegal}
          onContactClick={openContact}
          onTrustClick={openTrust}
          onFindParking={handleFindParking}
          onAboutClick={openAbout}
          onHostClick={openHost}
          onHelpClick={openHelp}
          onDriverClick={openDriver}
        />
      ) : screen === "guest-booking" ? (
        <div style={{minHeight:'100vh',background:C.warmWhite}}>
          <Header tab="Browse" onTabChange={changeTab} onLogoClick={goHome} user={user} onShowAuth={()=>setShowAuth(true)} onSignOut={handleSignOut} onHostClick={openHost} onAboutClick={openAbout} onTrustClick={openTrust} onHelpClick={openHelp} />
          <main id="main-content" tabIndex={-1}><GuestBookingPage onFindParking={handleFindParking} /></main>
          <HomeFooter onLegalClick={openLegal} onContactClick={openContact} onTrustClick={openTrust} onAboutClick={openAbout} onHelpClick={openHelp} onHostClick={openHost} onDriverClick={openDriver} />
        </div>
      ) : screen === "contact" ? (
        <ContactPage
          tab={tab}
          onTabChange={changeTab}
          onLogoClick={goHome}
          user={user}
          onShowAuth={() => setShowAuth(true)}
          onSignOut={handleSignOut}
          onLegalClick={openLegal}
          onTrustClick={openTrust}
          onAboutClick={openAbout}
          onHelpClick={openHelp}
          onHostClick={openHost}
          onDriverClick={openDriver}
        />
      ) : (
        <div style={{ minHeight: "100vh", background: C.warmWhite }}>
          <style>{`@import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&display=swap');`}</style>
          <Header tab={tab} onTabChange={changeTab} onLogoClick={goHome} user={user} onShowAuth={() => setShowAuth(true)} onSignOut={handleSignOut} onHostClick={openHost} onAboutClick={openAbout} onTrustClick={openTrust} onHelpClick={openHelp} />
          <main id="main-content" tabIndex={-1}>
          {driverProfileCompletion && !driverProfileCompletion.complete && tab !== "Profile" && (
            <div className="ps-profile-reminder" role="status">
              <span><strong>Complete your Driver profile</strong> · {driverProfileCompletion.completed} of {driverProfileCompletion.total} details ready</span>
              <button type="button" onClick={() => changeTab("Profile")}>Complete profile →</button>
            </div>
          )}
          <CheckoutCancellation key={user?.id || "anonymous"} holdId={checkoutHoldToCancel} user={user} />
          <CheckoutCancellation key={`extension-${user?.id || "anonymous"}`} holdId={extensionHoldToCancel} user={user} extension />
          <CheckoutReturnNotice kind={checkoutBanner} onDismiss={() => setCheckoutBanner(null)} />
          <CheckoutReturnNotice kind={connectBanner} onDismiss={() => setConnectBanner(null)} />
          {tab === "Browse" && (messageBookingId
            ? <EmailMessageListing onVehicleUpdated={vehicle => setUser(current => current?.id === vehicle.id ? { ...current, ...vehicle } : current)} key={JSON.stringify([user?.id, messageBookingId])} bookingId={messageBookingId} user={user} onMessage={setMessageThread} onBack={closeEmailListing} onPreviewRoute={previewParkingRoute} onNavigateToParking={navigateToParking} onChangeNavigationApp={changeNavigationApp} />
            : <BrowseView onHostClick={openHost} onVehicleUpdated={vehicle => setUser(current => current?.id === vehicle.id ? { ...current, ...vehicle } : current)} key={browseKey} onMessage={setMessageThread} onPreviewRoute={previewParkingRoute} onNavigateToParking={navigateToParking} onChangeNavigationApp={changeNavigationApp} onOpenDiscover={() => changeTab("Discover")} onRequestSignIn={() => { setAuthInitialScreen("signin"); setShowAuth(true); }} user={user} autoFocusSearch={browseAutoFocus} autoLocate={browseAutoLocate} initialLocation={browseInitialLocation} initialQuery={browseInitialQuery} initialEvent={browseInitialEvent} initialRestaurant={browseInitialRestaurant} />)}
          {["Discover", "Restaurants", "Events & Festivals"].includes(tab) && <DiscoverView mode={tab === "Restaurants" ? "restaurants" : tab === "Events & Festivals" ? "events" : null} onModeChange={changeTab} onFindParking={handleDiscoverFindParking} onBrowseParking={handleFindParking} />}
          {tab === "Messages" && requireAuth(<MessagesView key={user?.id} onOpenThread={setMessageThread} user={user} />, "Sign in to view your messages.")}
          {tab === "Profile" && user?.role === "host" && <HostProfileView key={user.id} user={user} client={supabase} onProfileUpdated={profile => setUser(current => current?.id === profile.id && current.role === "host" ? { ...current, ...profile } : current)} />}
          {tab === "Profile" && user?.role !== "host" && requireDriver(<DriverProfileView key={user?.id} user={user} onProfileUpdated={profile => setUser(current => current?.id === profile.id ? { ...current, ...profile } : current)} />)}
          {tab === "List Your Driveway" && requireHost(<ListDrivewayView key={user?.id} user={user} />)}
          {tab === "My Bookings" && requireAuth(<MyBookingsView key={user?.id} onMessage={setMessageThread} onExtend={setExtendBookingId} onNavigateToParking={navigateToParking} onChangeNavigationApp={changeNavigationApp} user={user} highlightBookingId={viewBookingId} />, "Sign in to view your bookings.")}
          {tab === "Host Dashboard" && requireHost(<HostDashboard key={user?.id} user={user} setTab={changeTab} />)}
          {tab === "Host approvals" && requireAuth(user?.canReviewHostApplications ? <HostApplicationsView key={user.id} client={supabase} user={user} review /> : <p role="alert">Sign in with the MyParkShare approval account to review Host applications.</p>, "Sign in to review Host applications.")}
          {tab === "Transactions" && requireAuth(user?.role === "driver"
            ? <TransactionsView key={"driver:" + user?.id} user={user} onManageRefunds={openRefundManager} />
            : requireHost(<TransactionsView key={"host:" + user?.id} user={user} onManageRefunds={openRefundManager} />), "Sign in to view your transactions.")}
          {tab !== "Profile" && <ParkerHelp onHelpClick={openHelp} onContactClick={openContact} />}
          </main>
          {messageThread && <MessagingPanel key={messageConversationKey(user?.id, messageThread)} listing={messageThread} onClose={() => setMessageThread(null)} user={user} />}
          <HomeFooter onLegalClick={openLegal} onContactClick={openContact} onTrustClick={openTrust} onAboutClick={openAbout} onHelpClick={openHelp} onHostClick={openHost} onDriverClick={openDriver} />
        </div>
      )}
      {(screen === "host" || screen === "host-calculator") && hostOnboardingAccount && <HostOnboarding key={hostOnboardingAccount.id} accountId={hostOnboardingAccount.id} auth={supabase.auth} onClose={() => setHostOnboardingAccount(null)} onReady={openHostAuth} />}
      {showAuth && <DeferredAuth key={authRecoveryRevision} Dialog={NativeDialog}><SignInModal key={authRecoveryRevision} initialScreen={authInitialScreen} recoveryAccountId={authRecoveryAccountId} onRecoveryComplete={() => setAuthRecoveryCompletedRevision(revision => revision + 1)} signupRole={hostAuthIntent ? "host" : null} onClose={() => { setShowAuth(false); setAuthInitialScreen("landing"); setAuthRecoveryAccountId(null); setHostAuthIntent(false); }} onAuth={handleAuth} /></DeferredAuth>}
      {!showAuth && messageBookingId && !user && <DeferredAuth Dialog={NativeDialog}><SignInModal initialScreen="signin" closeOnAuth={false} onClose={closeEmailListing} onAuth={handleAuth} /></DeferredAuth>}
      {navigationRequest && (
        <NavigationChooser
          key={navigationRequestKey}
          request={navigationRequest}
          preferredProvider={preferredNavigationProvider}
          onChoose={chooseNavigationProvider}
          onClose={closeNavigationRequest}
        />
      )}
      {extendBookingId && !showAuth && (
        user ? (
          <ExtendSessionModal key={JSON.stringify([user.id, extendBookingId])} bookingId={extendBookingId} user={user} isContextCurrent={isExtensionContextCurrent} onClose={() => setExtendBookingId(null)} />
        ) : (
          // Arrived from an email link while signed out — ask them to sign
          // in first, then hand straight back to the extend modal rather
          // than losing which booking they clicked through for.
          <DeferredAuth Dialog={NativeDialog}><SignInModal initialScreen="signin" closeOnAuth={false} onClose={() => setExtendBookingId(null)} onAuth={handleAuth} /></DeferredAuth>
        )
      )}
    </>
  );
}


