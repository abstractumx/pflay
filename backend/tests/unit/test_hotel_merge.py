"""Which partner listings are the same property."""

from app.domains.hotels.merge import Listing, merge, name_score, room_type, same_property
from app.integrations.hotels import HotelContent


def h(name, address, lat=45.4720, lon=9.1880, **kw) -> HotelContent:
    return HotelContent(partner_ref=name, name=name, address=address, lat=lat, lon=lon, **kw)


def test_shared_code_decides_both_ways():
    a = h("Aurora House", "12 Market Street, Milan", codes={"giata": "1"})
    assert same_property(a, h("Totally Different", "1 Other Rd", lat=45.5, codes={"giata": "1"}))
    assert not same_property(a, h("Aurora House", "12 Market Street, Milan", codes={"giata": "2"}))


def test_renamed_and_shifted_listing_merges():
    a = h("Aurora House", "12 Market Street, Milan")
    b = h("AURORA HOUSE HOTEL", "Market St. 12, MILAN", lat=45.4723, lon=9.1884)  # ~45 m off
    assert name_score(a.name, b.name) == 1
    assert same_property(a, b)


def test_brand_siblings_next_door_stay_apart():
    a = h("Halcyon Central Hotel", "40 Station Road, Milan")
    b = h("Halcyon Garden Hotel", "44 Station Road, Milan", lat=45.4722)
    assert not same_property(a, b)


def test_same_name_far_apart_stays_apart():
    assert not same_property(h("Wren Hall", "3 Mill Street"), h("Wren Hall", "9 Canal Walk", lat=45.49))


def test_one_partner_never_merges_with_itself():
    a, b = h("Aurora House", "12 Market Street"), h("Aurora House", "12 Market Street")
    clusters = merge([Listing("p1", a, []), Listing("p1", b, [])])
    assert len(clusters) == 2


def test_clusters_and_aliases():
    coded = h("Aurora House Hotel", "12 Market Street, Milan", codes={"giata": "77"})
    clusters = merge([Listing("chain", coded, []), Listing("site", h("Aurora House", "12 Market Street, Milan"), []),
                      Listing("bank", h("AURORA HOUSE HOTEL", "Market St. 12", lat=45.4722), []),
                      Listing("site", h("Wren Hall", "3 Mill Street", lat=45.49), [])])
    assert sorted(len(c.listings) for c in clusters) == [1, 3]
    big = next(c for c in clusters if len(c.listings) == 3)
    assert big.id == "g-77" and len(big.aliases) == 4


def test_room_type_normalizes_partner_wording():
    assert room_type("Deluxe King Room", "1 king bed") == room_type("Deluxe Room, 1 king bed") == room_type("DELUXE KING") == "deluxe-king"
    assert room_type("Twin Room", "2 single beds") == room_type("STANDARD TWIN") == "standard-twin"
    assert room_type("Standard Room, 2 single beds") == "standard-twin"
    assert room_type("Family (1 double + 2 single beds)") == "family-double"
    assert room_type("Junior Suite (1 king bed + sofa bed)") == "junior-suite-king"
