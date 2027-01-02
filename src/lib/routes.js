export const SITE_ORIGIN = "https://www.myparkshare.ca";

const ROUTES = [
  {path:'/guest-booking',screen:'guest-booking',title:'Your Guest Booking | MyParkShare',description:'Manage your guest parking reservation securely without an account.',private:true},
  {path:"/host-applications",screen:"app",tab:"Host approvals",title:"Host Application Approvals | MyParkShare",description:"Privately review MyParkShare Host applications.",private:true},
  {
    path: "/",
    screen: "landing",
    title: "MyParkShare | Find or List Private Parking",
    description: "Find convenient private parking near your destination or earn income by listing your available driveway with MyParkShare.",
  },
  {
    path: "/parking",
    screen: "app",
    tab: "Browse",
    title: "Find Private Parking Near You | MyParkShare",
    description: "Search and compare private parking spaces near your destination with MyParkShare.",
  },
  {
    path: "/discover",
    screen: "app",
    tab: "Discover",
    title: "Discover Restaurants and Events | MyParkShare",
    description: "Find restaurants, events and festivals, then search for convenient MyParkShare parking nearby.",
  },
  {
    path: "/discover/restaurants",
    screen: "app",
    tab: "Restaurants",
    title: "Discover Restaurants | MyParkShare",
    description: "Search restaurants by name, area or cuisine, then find MyParkShare parking nearby.",
  },
  {
    path: "/discover/festivals",
    screen: "app",
    tab: "Events & Festivals",
    title: "Discover Events and Festivals | MyParkShare",
    description: "Explore events and festivals by venue, category or date, then find MyParkShare parking nearby.",
  },
  {
    path: "/my-bookings",
    screen: "app",
    tab: "My Bookings",
    title: "My Bookings | MyParkShare",
    description: "Review and manage your MyParkShare parking reservations.",
    private: true,
  },
  {
    path: "/messages",
    screen: "app",
    tab: "Messages",
    title: "Messages | MyParkShare",
    description: "View your MyParkShare booking conversations.",
    private: true,
  },
  {
    path: "/profile",
    screen: "app",
    tab: "Profile",
    title: "My Profile | MyParkShare",
    description: "Manage your private MyParkShare account profile.",
    private: true,
  },
  {
    path: "/list-your-driveway",
    screen: "app",
    tab: "List Your Driveway",
    title: "List Your Driveway | MyParkShare",
    description: "Create and manage a private parking listing with MyParkShare.",
    private: true,
  },
  {
    path: "/host-dashboard",
    screen: "app",
    tab: "Host Dashboard",
    title: "Host Dashboard | MyParkShare",
    description: "Manage your MyParkShare listings, reservations and hosting activity.",
    private: true,
  },
  {
    path: "/transactions",
    screen: "app",
    tab: "Transactions",
    title: "Transactions | MyParkShare",
    description: "Review your MyParkShare transaction history.",
    private: true,
  },
  {
    path: "/drivers",
    screen: "driver",
    title: "Parking for Drivers | MyParkShare",
    description: "Find and reserve convenient private parking near your destination with MyParkShare.",
  },
  {
    path: "/host-calculator",
    screen: "host-calculator",
    title: "Host Earnings Calculator | MyParkShare",
    description: "See what your driveway could earn. Adjust your price, availability and expected booked hours with the free MyParkShare Host earnings calculator.",
  },
  {
    path: "/hosts",
    screen: "host",
    title: "Rent Out Your Driveway | MyParkShare",
    description: "Earn income by listing your available driveway or private parking space on MyParkShare.",
  },
  {
    path: "/about",
    screen: "about",
    title: "About MyParkShare | Private Parking Marketplace",
    description: "Learn how MyParkShare connects drivers with trusted private parking hosts across Canada.",
  },
  {
    path: "/trust-and-safety",
    screen: "trust",
    title: "Trust and Safety | MyParkShare",
    description: "Learn how MyParkShare helps drivers and hosts enjoy safer, clearer private parking experiences.",
  },
  {
    path: "/help",
    screen: "help",
    title: "Help and FAQ | MyParkShare",
    description: "Find answers about MyParkShare bookings, hosting, payments, accounts and parking reservations.",
  },
  {
    path: "/contact",
    screen: "contact",
    title: "Contact MyParkShare",
    description: "Contact MyParkShare for help with parking reservations, hosting, payments or your account.",
  },
  {
    path: "/terms",
    screen: "legal",
    anchor: "terms",
    title: "Terms and Conditions | MyParkShare",
    description: "Read the MyParkShare terms and conditions for drivers, hosts and visitors.",
  },
  {
    path: "/privacy",
    screen: "legal",
    anchor: "privacy",
    title: "Privacy Policy | MyParkShare",
    description: "Read the MyParkShare privacy policy and learn how personal information is handled.",
  },
  {
    path: "/payments", screen: "legal", anchor: "payments",
    title: "Payment Processing Agreement | MyParkShare",
    description: "Read how MyParkShare processes payments, fees, refunds and Host payouts.",
  },
  {
    path: "/liability", screen: "legal", anchor: "liability",
    title: "Liability Disclaimer | MyParkShare",
    description: "Read the MyParkShare liability disclaimer for Drivers, Hosts and visitors.",
  },
  {
    path: "/cancellations", screen: "legal", anchor: "cancellations",
    title: "Cancellations and Refunds | MyParkShare",
    description: "Read MyParkShare cancellation deadlines, refunds and parking problem support.",
  },
];

const NOT_FOUND_ROUTE = {
  path: null,
  screen: "not-found",
  title: "Page not found | MyParkShare",
  description: "This address does not lead to a MyParkShare page. Find parking or return to the homepage.",
  notFound: true,
};

const ROUTE_BY_PATH = new Map(ROUTES.map(route => [route.path, route]));
const ROUTE_ALIASES = new Map([["/discover/events", "/discover/festivals"], ["/index.html", "/"]]);
const ROUTE_BY_TAB = new Map(ROUTES.filter(route => route.tab).map(route => [route.tab, route]));
const ROUTE_BY_LEGAL_SECTION = new Map(ROUTES.filter(route => route.screen === "legal").map(route => [route.anchor, route]));
const ROUTE_BY_SCREEN = new Map(ROUTES.filter(route => !route.tab && route.screen !== "legal").map(route => [route.screen, route]));

export function normalizePathname(pathname = "/") {
  const clean = `/${String(pathname || "").split("?")[0].split("#")[0].replace(/^\/+|\/+$/g, "")}`;
  return clean === "/" ? clean : clean.toLowerCase();
}

export function getRouteFromPath(pathname = "/") {
  const normalizedPath = normalizePathname(pathname);
  const documentRoute = normalizedPath.endsWith("/index.html") ? normalizedPath.slice(0, -11) || "/" : normalizedPath;
  return ROUTE_BY_PATH.get(ROUTE_ALIASES.get(documentRoute) || documentRoute) || NOT_FOUND_ROUTE;
}

export function getRouteForState(screen, tab = "Browse", anchor = null) {
  if (screen === "not-found") return NOT_FOUND_ROUTE;
  if (screen === "legal") return ROUTE_BY_LEGAL_SECTION.get(anchor) || ROUTE_BY_PATH.get("/terms");
  if (screen === "app") return ROUTE_BY_TAB.get(tab) || ROUTE_BY_PATH.get("/parking");
  return ROUTE_BY_SCREEN.get(screen) || ROUTE_BY_PATH.get("/");
}

function ensureMeta(selector, attributes) {
  let element = document.head.querySelector(selector);
  if (!element) {
    element = document.createElement("meta");
    Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, value));
    document.head.appendChild(element);
  }
  return element;
}

export function updateRouteMetadata(route) {
  if (typeof document === "undefined") return;
  const activeRoute = route || ROUTE_BY_PATH.get("/");
  const canonicalUrl = activeRoute.notFound ? null : `${SITE_ORIGIN}${activeRoute.path}`;

  document.title = activeRoute.title;
  ensureMeta('meta[name="description"]', { name: "description" }).setAttribute("content", activeRoute.description);
  ensureMeta('meta[name="robots"]', { name: "robots" }).setAttribute("content", (activeRoute.private || activeRoute.notFound) ? "noindex, nofollow" : "index, follow");
  ensureMeta('meta[property="og:title"]', { property: "og:title" }).setAttribute("content", activeRoute.title);
  ensureMeta('meta[property="og:description"]', { property: "og:description" }).setAttribute("content", activeRoute.description);
  ensureMeta('meta[name="twitter:title"]', { name: "twitter:title" }).setAttribute("content", activeRoute.title);
  ensureMeta('meta[name="twitter:description"]', { name: "twitter:description" }).setAttribute("content", activeRoute.description);
  if (canonicalUrl) ensureMeta('meta[property="og:url"]', { property: "og:url" }).setAttribute("content", canonicalUrl);
  else document.head.querySelector('meta[property="og:url"]')?.remove();

  let canonical = document.head.querySelector('link[rel="canonical"]');
  if (!canonicalUrl) { canonical?.remove(); return; }
  if (!canonical) {
    canonical = document.createElement("link");
    canonical.setAttribute("rel", "canonical");
    document.head.appendChild(canonical);
  }
  canonical.setAttribute("href", canonicalUrl);
}

export const PARKSHARE_ROUTES = ROUTES;

// Route HTML filenames are shared by the build and deployment routing checks.
export function routeDocumentPath(route) {
  if (!route || typeof route.path !== "string" || !/^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/.test(route.path)) throw new Error("Invalid static route path");
  return route.path === "/" ? "/index.html" : route.path + "/index.html";
}
