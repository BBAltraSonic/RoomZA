// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ViewportDiscoveryScreen } from "./viewport-discovery-screen";
import type { DiscoveryMapProps } from "./discovery-map";
import type { DiscoveryPlace } from "@/features/places/place";
import type { ViewportQuery, ViewportResponse } from "./viewport-contract";
const fixture = vi.hoisted(() => ({ map: null as DiscoveryMapProps | null, query: null as ViewportQuery | null, feed: null as ViewportResponse | null, loading: false, error: false, refresh: vi.fn() }));
const areaId="b247a158-ae5d-4ed8-b1d4-a0081f3f7cdb";
const place: DiscoveryPlace={id:areaId,providerId:"fixture",label:"Rondebosch",secondaryLabel:"Cape Town",fullAddress:"Rondebosch, Cape Town",center:{lat:-33.96,lng:18.48},bounds:{west:18.45,south:-34,east:18.52,north:-33.9}};
vi.mock("next/navigation",()=>({useSearchParams:()=>new URLSearchParams(),useRouter:()=>({push:(href:string)=>window.history.pushState(window.history.state,"",href)})}));
vi.mock("./discovery-map-loader",()=>({DiscoveryMapLoader:(props:DiscoveryMapProps)=>{fixture.map=props; return <div data-testid="pins">{props.points.map(p=><span key={p.id}>{p.title}</span>)}</div>;}}));
vi.mock("./use-viewport-feed",()=>({useViewportFeed:(query:ViewportQuery|null)=>{fixture.query=query;return {feed:fixture.feed,loading:fixture.loading,error:fixture.error,refresh:fixture.refresh};}}));
vi.mock("@/features/map-discovery/location-selector",()=>({LocationSelector:({onSelect}:{onSelect:(place:DiscoveryPlace)=>void})=><button onClick={()=>onSelect(place)}>Choose fixture location</button>}));
beforeEach(()=>{window.sessionStorage.clear();vi.stubGlobal("matchMedia",vi.fn((query)=>({matches:query.includes("min-width: 1024"),media:query,addEventListener:vi.fn(),removeEventListener:vi.fn()})));});
afterEach(()=>{cleanup();vi.unstubAllGlobals();window.history.replaceState(null,"","/");fixture.map=null;fixture.query=null;fixture.feed=null;fixture.loading=false;fixture.error=false;});
it.each(["shopping","tourism","event"] as const)("loads %s from initial map bounds without area selection or a card click",category=>{
  window.history.replaceState({preserved:true},"","/offers");
  render(<ViewportDiscoveryScreen category={category}/>);
  expect(fixture.map).not.toBeNull();expect(fixture.query).toBeNull();
  act(()=>fixture.map!.onBoundsChange!({west:18,south:-34,east:19,north:-33}));
  expect(fixture.query).toMatchObject({category,bounds:{west:18,south:-34,east:19,north:-33}});
  expect(new URL(window.location.href).searchParams.get("bbox")).toBe("18,-34,19,-33");
  expect(window.history.state).toEqual({preserved:true});
  expect(screen.queryByText(/Choose a location to see/)).not.toBeInTheDocument();
});
it("uses shared bounds before area and carries them across category tabs",()=>{
  vi.stubGlobal("fetch",vi.fn(()=>new Promise(()=>{})));
  window.history.replaceState(null,"",`/offers?areaId=${areaId}&bbox=20,-30,21,-29`);
  render(<ViewportDiscoveryScreen category="shopping"/>);
  expect(fixture.map?.targetBounds).toEqual({west:20,south:-30,east:21,north:-29});
  fireEvent.click(screen.getByRole("button",{name:"Filters"}));
  for(const label of ["Places","Events"]) expect(new URL(screen.getByRole("link",{name:label}).getAttribute("href")!,window.location.origin).searchParams.get("bbox")).toBe("20,-30,21,-29");
});
it("should_keep_special_type_and_quick_filters_behind_the_filters_button",()=>{
  window.history.replaceState(null,"","/offers?bbox=20,-30,21,-29&quick=ending-today");
  render(<ViewportDiscoveryScreen category="shopping"/>);
  expect(screen.queryByRole("navigation",{name:"Special type"})).not.toBeInTheDocument();
  expect(screen.queryByRole("button",{name:"Ending today"})).not.toBeInTheDocument();
  const toggle=screen.getByRole("button",{name:/Filters/});
  expect(toggle).toHaveAttribute("aria-expanded","false");
  expect(toggle).toHaveTextContent("1");
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded","true");
  expect(screen.getByRole("navigation",{name:"Special type"})).toBeVisible();
  expect(screen.getByRole("button",{name:"Ending today"})).toHaveAttribute("aria-pressed","true");
  expect(screen.getByRole("button",{name:"New this week"})).toBeVisible();
  fireEvent.click(screen.getByRole("button",{name:"Close filters"}));
  expect(screen.queryByRole("navigation",{name:"Special type"})).not.toBeInTheDocument();
});
it("resolves a legacy area link before positioning and requesting its viewport",async()=>{
  let resolve!: (response:Response)=>void;
  // Only the place lookup answers; other requests (such as saved specials) stay pending.
  vi.stubGlobal("fetch",vi.fn((url:string)=>new Promise<Response>(done=>{if(String(url).startsWith("/api/places/"))resolve=done;})));
  window.history.replaceState(null,"",`/offers?areaId=${areaId}`);
  render(<ViewportDiscoveryScreen category="tourism"/>);
  expect(fixture.map).toBeNull();expect(fixture.query).toBeNull();
  await act(async()=>resolve(Response.json({data:{place}})));
  expect(fixture.map?.targetBounds).toEqual(place.bounds);
  act(()=>fixture.map!.onBoundsChange!(place.bounds));
  expect(fixture.query?.bounds).toEqual(place.bounds);
  act(()=>fixture.map!.onBoundsChange!({west:20,south:-30,east:21,north:-29}));
  expect(fixture.query?.bounds.west).toBe(20);
  expect(fixture.query).not.toHaveProperty("areaId");
});
it("location selection moves the camera and subsequent movement leaves the suburb",()=>{
  vi.stubGlobal("fetch",vi.fn(()=>new Promise(()=>{})));
  window.history.replaceState(null,"","/offers?bbox=20,-30,21,-29");
  render(<ViewportDiscoveryScreen category="shopping"/>);
  fireEvent.click(screen.getByRole("button",{name:"Choose fixture location"}));
  expect(fixture.map?.targetBounds).toEqual(place.bounds);
  act(()=>fixture.map!.onBoundsChange!({west:22,south:-30,east:23,north:-29}));
  expect(fixture.query?.bounds.west).toBe(22);
});
it("renders cards and pins from the same results, retaining them with a retry message",()=>{
  const id="11111111-1111-4111-8111-111111111111";
  fixture.feed={category:"event",bounds:place.bounds,serverNow:"2026-10-08T00:00:00Z",totalCount:251,items:[{entryId:id,category:"event",approvedAt:"2026-10-08T00:00:00Z",state:"upcoming",content:{title:"Fixture concert",description:"Fixture only",venueName:"Fixture hall",areaId,address:"Rondebosch",latitude:-33.96,longitude:18.48,startsAt:"2026-10-09T17:00:00Z",endsAt:"2026-10-09T20:00:00Z"}}]};
  fixture.error=true;
  render(<ViewportDiscoveryScreen category="event"/>);
  expect(screen.getByTestId("pins")).toHaveTextContent("Fixture concert");
  expect(screen.getByRole("heading",{name:"Fixture concert"})).toBeVisible();
  expect(screen.getByRole("alert")).toHaveTextContent("Previously loaded results remain available");
  expect(screen.getByText(/Showing up to 250 listings/)).toBeVisible();
  fireEvent.click(screen.getByRole("button",{name:"Refresh specials"}));expect(fixture.refresh).toHaveBeenCalled();
});
const feedEvent=(id:string,title:string)=>({entryId:id,category:"event" as const,approvedAt:"2026-10-08T00:00:00Z",state:"live" as const,content:{title,description:"Fixture only",venueName:"Fixture hall",areaId,address:"Rondebosch",latitude:-33.96,longitude:18.48,startsAt:"2026-10-08T00:00:00Z",endsAt:"2026-10-09T20:00:00Z"}});
const firstId="11111111-1111-4111-8111-111111111111",secondId="22222222-2222-4222-8222-222222222222";
function stubSpecialsApi(){
  vi.stubGlobal("fetch",vi.fn(async(url:string)=>{
    if(String(url).startsWith("/api/saved-specials")) return Response.json({authenticated:false,targets:[]});
    const id=String(url).split("/").pop()!;
    return Response.json({item:feedEvent(id,id===firstId?"Fixture concert":"Fixture market"),serverNow:"2026-10-08T00:00:00Z"});
  }));
}
it("should_open_a_linked_special_in_the_swipe_feed_when_the_specials_flag_is_on",{timeout:30000},async()=>{
  stubSpecialsApi();
  fixture.feed={category:"event",bounds:place.bounds,serverNow:"2026-10-08T00:00:00Z",totalCount:2,items:[feedEvent(firstId,"Fixture concert"),feedEvent(secondId,"Fixture market")]};
  window.history.replaceState(null,"",`/offers?kind=event&detailId=${firstId}`);
  render(<ViewportDiscoveryScreen category="event" specialsFeedMode="on"/>);
  const feed=await screen.findByRole("region",{name:"events feed"},{timeout:10000});
  expect(within(feed).getByRole("heading",{name:"Fixture concert"})).toBeVisible();
  expect(screen.queryByRole("group",{name:"Special details"})).not.toBeInTheDocument();
  // On desktop the feed takes the list's place in the left panel, with no header row and no floating card.
  expect(feed.closest('[data-slot="discovery-rail-detail"]')).not.toBeNull();
  expect(document.querySelector('[data-slot="desktop-floating-details"]')).toBeNull();
  expect(feed.querySelector("header")).toBeNull();
  fireEvent.click(within(feed).getByRole("button",{name:"Pass"}));
  await vi.waitFor(()=>expect(new URL(window.location.href).searchParams.get("detailId")).toBe(secondId),{timeout:10000});
  expect(new URL(window.location.href).searchParams.has("view")).toBe(false);
  await vi.waitFor(()=>expect(fixture.map?.passedIds?.has(firstId)).toBe(true),{timeout:10000});
  // The feed is the only explore view: no way back to the map or list.
  expect(within(feed).queryByRole("button",{name:"List"})).not.toBeInTheDocument();
  expect(within(feed).queryByRole("button",{name:"Map"})).not.toBeInTheDocument();
  expect(within(feed).queryByRole("button",{name:/Open on map/})).not.toBeInTheDocument();
  // The sort moves from the hidden results panel onto the feed's top row.
  const toolbar=feed.querySelector<HTMLElement>('[data-slot="feed-toolbar"]')!;
  expect(within(toolbar).getByRole("button",{name:"Ending soon"})).toBeInTheDocument();
});
it("should_open_the_swipe_feed_without_a_linked_special_when_the_specials_flag_is_on",{timeout:30000},async()=>{
  stubSpecialsApi();
  fixture.feed={category:"event",bounds:place.bounds,serverNow:"2026-10-08T00:00:00Z",totalCount:2,items:[feedEvent(firstId,"Fixture concert"),feedEvent(secondId,"Fixture market")]};
  // An old link's map/feed switch means nothing now and is dropped from the address.
  window.history.replaceState(null,"","/offers?kind=event&view=map");
  render(<ViewportDiscoveryScreen category="event" specialsFeedMode="on"/>);
  const feed=await screen.findByRole("region",{name:"events feed"},{timeout:10000});
  expect(new URL(window.location.href).searchParams.has("view")).toBe(false);
  expect(new URL(window.location.href).searchParams.get("kind")).toBe("event");
  expect(await within(feed).findByRole("heading",{name:"Fixture concert"},{timeout:10000})).toBeVisible();
  expect(screen.queryByRole("button",{name:"Feed"})).not.toBeInTheDocument();
  // Filters toggles its panel and leaves the feed open.
  fireEvent.click(screen.getByRole("button",{name:/Filters/}));
  expect(screen.getByRole("region",{name:"Filters"})).toBeInTheDocument();
  expect(screen.getByRole("region",{name:"events feed"})).toBeInTheDocument();
});
it("should_keep_the_detail_surface_when_the_specials_flag_is_off",()=>{
  stubSpecialsApi();
  fixture.feed={category:"event",bounds:place.bounds,serverNow:"2026-10-08T00:00:00Z",totalCount:1,items:[feedEvent(firstId,"Fixture concert")]};
  window.history.replaceState(null,"",`/offers?kind=event&detailId=${firstId}`);
  render(<ViewportDiscoveryScreen category="event" specialsFeedMode="preview"/>);
  expect(screen.getByRole("group",{name:"Special details"})).toBeInTheDocument();
  expect(screen.queryByRole("button",{name:"Feed"})).not.toBeInTheDocument();
});
