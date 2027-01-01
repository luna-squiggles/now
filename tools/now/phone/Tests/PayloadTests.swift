import Foundation
import Testing
@testable import NowPhone

private let utc = TimeZone(identifier: "UTC")!
private func when(_ s: String) -> Date { try! Date(s, strategy: .iso8601) }

@Test func datesAreLocal() {
    let d = when("2026-12-31T16:00:00Z")
    #expect(Make.date(d, utc) == "2026-12-31")
    #expect(Make.date(d, TimeZone(identifier: "Asia/Tokyo")!) == "2027-01-01")
    #expect(Make.time(d) == "2026-12-31T16:00:00Z")
}

@Test func fullSendCoversLastYearToo() {
    var c = Calendar(identifier: .gregorian); c.timeZone = utc
    let now = when("2027-01-10T12:00:00Z")
    #expect(Make.start(full: true, now: now, calendar: c) == when("2025-12-25T00:00:00Z")) // all of 2026, from January
    #expect(Make.start(full: true, now: when("2026-12-31T23:00:00Z"), calendar: c) == when("2024-12-25T00:00:00Z"))
    c.timeZone = TimeZone(identifier: "Asia/Tokyo")!
    #expect(Make.start(full: true, now: when("2026-12-31T16:00:00Z"), calendar: c) == when("2025-12-24T15:00:00Z")) // already 2027 there
    c.timeZone = utc
    #expect(Make.start(full: false, now: now, calendar: c) == when("2027-01-02T00:00:00Z"))
}

@Test func everythingIsSentOnce() {
    var c = Calendar(identifier: .gregorian); c.timeZone = utc
    let january = when("2027-01-01T00:30:00Z")
    #expect(Make.needsAll(sentFrom: nil, now: january, calendar: c)) // nothing sent, or by an earlier version
    #expect(!Make.needsAll(sentFrom: "2024-12-25", now: january, calendar: c)) // sent on 31 December
    #expect(!Make.needsAll(sentFrom: "2025-12-25", now: january, calendar: c))
    #expect(!Make.needsAll(sentFrom: "2025-12-25", now: when("2030-06-01T00:00:00Z"), calendar: c))
}

@Test func longHistoriesGoInPieces() {
    func days(_ n: Int) -> [Payload.Day] { (0..<n).map { .init(date: "d\($0)", steps: $0) } }
    var p = Payload(location: .init(city: "Kyoto", countryCode: "JP", timezone: "Asia/Tokyo", at: "x"),
                    steps: .init(asOf: "x", timezone: "UTC", replace: true, days: days(738)))
    p.climbed = .init(asOf: "x", timezone: "UTC", replace: true, days: [.init(date: "d1", floors: 2)])
    let sent = p.pieces()
    #expect(sent.map { $0.steps!.days.count } == [338, 400])
    #expect(sent.flatMap { $0.steps!.days } == days(738))
    #expect(sent[0].location == nil && sent[0].climbed == nil && sent[1].location == p.location && sent[1].climbed == p.climbed)
    p.steps!.days = days(400)
    #expect(p.pieces() == [p])
    #expect(Payload(steps: .init(asOf: "x", timezone: "UTC", days: days(1000))).pieces().map { $0.steps!.days.count } == [200, 400, 400])
}

@Test func citiesAndPlanes() {
    #expect(Make.city("Shibuya", country: "JP", zone: "Asia/Tokyo", address: "1 Road, Shibuya, Tokyo, Japan") == "Tokyo")
    #expect(Make.city("Kyoto", country: "JP", zone: "Asia/Tokyo", address: "1 Road, Kyoto, Japan") == "Kyoto")
    #expect(Make.isFlying(metresPerSecond: 240))
    #expect(!Make.isFlying(metresPerSecond: 89)) // a bullet train
    #expect(!Make.isFlying(metresPerSecond: -1)) // unknown
}

@Test func tokenOnlyGoesToSecureAddresses() {
    #expect(Make.endpoint("example.com")?.absoluteString == "https://example.com/now/ingest")
    #expect(Make.endpoint("https://example.com/now/")?.absoluteString == "https://example.com/now/ingest")
    #expect(Make.endpoint("http://example.com") == nil)
    #expect(Make.endpoint("") == nil)
}

@Test func saysWhatIsMissing() {
    #expect(Make.missing(site: " ", token: nil) == "Add your site and token first.")
    #expect(Make.missing(site: "", token: "t") == "Add your site first.")
    #expect(Make.missing(site: "example.com", token: "") == "Paste your token first.")
    #expect(Make.missing(site: "http://example.com", token: "t")?.contains("doesn't look right") == true)
    #expect(Make.missing(site: "example.com", token: "t") == nil)
}

@Test func saysWhatWasSent() {
    #expect(Make.report(sent: ["Kyoto"], waiting: []) == "Sent Kyoto.")
    #expect(Make.report(sent: ["Kyoto"], waiting: ["music"]) == "Sent Kyoto. Nothing yet for music.")
}

@Test func artistsAddUp() {
    let top = Make.topArtists([("B", 2), ("A", 1), ("A", 4), ("C", 0), ("", 9)])
    #expect(top == [.init(name: "A", plays: 5), .init(name: "B", plays: 2)])
}

@Test func nothingOptionalIsSentAsNull() throws {
    let p = Payload(steps: .init(asOf: "x", timezone: "UTC", replace: nil, days: [.init(date: "2027-01-01", steps: 5)]))
    #expect(String(decoding: try JSONEncoder().encode(p), as: UTF8.self).contains("null") == false)
}

@Test func floorsAreACountForEachDay() throws {
    let p = Payload(climbed: .init(asOf: "x", timezone: "UTC", replace: true, days: [.init(date: "2027-01-01", floors: 12)]))
    let sent = try JSONSerialization.jsonObject(with: JSONEncoder().encode(p)) as? NSDictionary
    #expect(sent == ["climbed": ["asOf": "x", "timezone": "UTC", "replace": true, "days": [["date": "2027-01-01", "floors": 12]]]])
    #expect(!p.isEmpty)
}

@Test func listeningCountsOnlyNewFinishedPlays() throws {
    let start = when("2027-01-01T10:00:00Z")
    func song(_ id: UInt64, _ plays: Int, _ last: String?) -> Listening.Song { .init(id: id, plays: plays, seconds: 240, last: last.map(when)) }
    var l = Listening(first: [song(1, 50, "2026-12-31T10:00:00Z"), song(2, 0, nil), song(3, 5, nil)], now: start)
    #expect(l.payload(utc) == .init(since: "2027-01-01", days: [])) // fifty old plays are not hours measured
    let later = [song(1, 52, "2027-01-02T09:00:00Z"), song(2, 1, "2027-01-02T23:30:00Z"), song(3, 4, nil), song(4, 9, "2027-01-02T09:00:00Z")]
    l.look(later, zone: utc, now: when("2027-01-03T00:00:00Z"))
    #expect(l.payload(utc).days == [.init(date: "2027-01-02", minutes: 12)]) // the new song 4 only sets a start
    let before = l
    l.look(later, zone: utc, now: when("2027-01-03T01:00:00Z")) // nothing new
    #expect(l == before)
    l.look([song(4, 10, "2027-01-03T02:00:00Z"), song(3, 5, "2026-12-01T00:00:00Z")], zone: utc, now: when("2027-01-03T03:00:00Z"))
    #expect(l.payload(utc).days.map(\.minutes) == [12, 4]) // an old play arriving late is left out
    #expect(try JSONDecoder().decode(Listening.self, from: JSONEncoder().encode(l)) == l)
}

/// Invented places on a made-up day.
@Test func photosBecomePlaces() {
    func snap(_ s: String, _ lat: Double, _ lon: Double, speed: Double = -1) -> PhotoPlaces.Snap { .init(date: when(s), latitude: lat, longitude: lon, speed: speed) }
    var p = PhotoPlaces()
    let snaps = [snap("2026-05-01T20:30:00Z", 64.141, -21.927), snap("2026-05-01T20:40:00Z", 64.142, -21.926), snap("2026-05-01T21:00:00Z", 64.143, -21.925),
                 snap("2026-05-02T09:00:00Z", 35.011, 135.768), snap("2026-05-02T16:00:00Z", 35.012, 135.768), snap("2026-05-02T16:20:00Z", 35.013, 135.768),
                 snap("2026-05-04T09:00:00Z", 48.857, 2.352), snap("2026-05-05T09:00:00Z", 0.5, -30.5), snap("2026-05-05T09:01:00Z", 0.5, -30.5),
                 snap("2026-05-06T09:00:00Z", 55.676, 12.568, speed: 230), snap("2026-05-06T09:01:00Z", 55.676, 12.568, speed: 230)]
    #expect(p.unknown(snaps).map(\.square).count == 4) // six near each other are two lookups, and one from a plane is none
    #expect(p.places(snaps).isEmpty) // nothing looked up yet
    p.areas[PhotoPlaces.square(snaps[0])] = .init(country: "IS", city: "Reykjavik", zone: "Atlantic/Reykjavik")
    #expect(p.places(snaps) == [.init(date: "2026-05-01", countryCode: "IS", city: "Reykjavik")]) // stopped partway: what's known is right
    p.areas[PhotoPlaces.square(snaps[3])] = .init(country: "JP", city: "Kyoto", zone: "Asia/Tokyo")
    p.areas[PhotoPlaces.square(snaps[6])] = .init(country: "FR", city: "Paris", zone: "Europe/Paris")
    p.areas[PhotoPlaces.square(snaps[7])] = .init(zone: "UTC") // open sea
    #expect(p.unknown(snaps).isEmpty)
    let places = p.places(snaps) // two in Kyoto after midnight there, only one before it, and one in Paris
    #expect(places == [.init(date: "2026-05-01", countryCode: "IS", city: "Reykjavik"), .init(date: "2026-05-03", countryCode: "JP", city: "Kyoto")])
    #expect(p.unsent(places) == places)
    p.didSend(places, all: false)
    #expect(p.unsent(places).isEmpty)
    #expect(p.unsent([places[0]]).isEmpty) // fewer photos to see now: what was sent stays
    let more = places + [.init(date: "2026-05-03", countryCode: "JP", city: "Nara")]
    #expect(p.unsent(more).map(\.date) == ["2026-05-03", "2026-05-03"]) // the whole day again
}

@Test func twoTownsWithOnePhotoEachAreStillACountry() {
    var p = PhotoPlaces()
    let a = PhotoPlaces.Snap(date: when("2026-05-01T09:00:00Z"), latitude: 51.05, longitude: 3.72), b = PhotoPlaces.Snap(date: when("2026-05-01T12:00:00Z"), latitude: 51.22, longitude: 4.40)
    p.areas = [PhotoPlaces.square(a): .init(country: "BE", city: "Ghent", zone: "Europe/Brussels"), PhotoPlaces.square(b): .init(country: "BE", city: "Antwerp", zone: "Europe/Brussels")]
    #expect(p.places([a, b]) == [.init(date: "2026-05-01", countryCode: "BE")])
    #expect(p.places([a, a]).isEmpty) // the same picture twice
}

@Test func extrasSayOnlyWhatTheyShould() throws {
    let e = Extras(photos: .init(days: [.init(date: "2026-05-01", countryCode: "BE", city: "Ghent")]), music: .init(at: "x", account: [.init(track: "T", artist: "A")]))
    let sent = try JSONSerialization.jsonObject(with: JSONEncoder().encode(e)) as? NSDictionary
    #expect(sent == ["photos": ["days": [["date": "2026-05-01", "countryCode": "BE", "city": "Ghent"]]], "music": ["at": "x", "account": [["track": "T", "artist": "A"]]]])
    #expect(Make.photosFrom(when("2027-01-10T12:00:00Z")) < when("2026-01-01T00:00:00Z"))
    #expect(try JSONDecoder().decode(Answer.self, from: Data(#"{"saved":{}}"#.utf8)).takes == nil)
}

@Test func onlyTownsLeaveThePhone() {
    for (name, country, town) in [("Camden, London", "GB", "London"), ("City of Westminster", "GB", "London"), ("Margate, Thanet", "GB", "Margate"), ("Paris", "FR", "Paris"),
                                  ("Reykjavík", "IS", "Reykjavík"), ("São Paulo", "BR", "São Paulo"), ("Saint-Denis", "FR", "Saint-Denis"), ("Tokyo", "JP", "Tokyo")] {
        #expect(Towns.town(name, country: country) == town)
    }
    #expect(Towns.town("Clovelly, Torridge", country: "GB") == nil)
    #expect(Towns.town("Paris", country: "XX") == nil)
    #expect(Towns.town(nil, country: "GB") == nil)
    #expect(Towns.plain("  Ærøskøbing/Łódź  2 ") == "ærøskøbing łodz 2")

    // Finer names an earlier version kept are put right, and those days go again.
    var known = PhotoPlaces()
    known.areas = ["0,0": .init(country: "GB", city: "Hackney, London", zone: "UTC"), "1,1": .init(country: "GB", city: "Clovelly, Torridge", zone: "UTC"), "2,2": .init(zone: "UTC")]
    known.sent = [.init(date: "2026-02-01", countryCode: "GB", city: "Hackney, London")]
    known.onlyTowns()
    #expect(known.areas["0,0"]?.city == "London" && known.areas["1,1"]?.city == nil && known.areas["1,1"]?.country == "GB")
    #expect(known.unsent([.init(date: "2026-02-01", countryCode: "GB", city: "London")]).map(\.city) == ["London"])
}

@Test func newSongsAtTheFront() {
    typealias A = Listening.Account
    #expect(A.new(["a", "b", "c"], since: ["a", "b", "c"]) == 0)
    #expect(A.new(["x", "a", "b"], since: ["a", "b", "c"]) == 1)
    #expect(A.new(["c", "a", "b"], since: ["a", "b", "c"]) == 1) // an old one again, if a song is listed once
    #expect(A.new(["a", "a", "b"], since: ["a", "b", "c"]) == 1) // or if each play is
    #expect(A.new(["x", "y", "z"], since: ["a", "b", "c"]) == 3)
    #expect(A.new(["x", "a"], since: ["a", "b", "c"]) == 1) // a shorter answer
    #expect(A.new(["b", "c", "d"], since: ["a", "b", "c"]) == nil) // an old list: its newest song has gone
}

@Test func streamedTimeIsNeverMoreThanTheTimeThatPassed() throws {
    let zone = TimeZone(identifier: "Asia/Tokyo")!
    func list(_ s: String) -> [Listening.Account.Song] { s.map { .init(id: String($0), seconds: 240) } }
    var l = Listening(first: [.init(id: 1, plays: 3, seconds: 600, last: nil)], now: when("2027-01-04T00:00:00Z"))
    l.look(account: list("abc"), zone: zone, now: when("2027-01-04T00:00:00Z")) // the first look counts nothing
    #expect(l.payload(zone).days.isEmpty)
    l.look(account: list("xyabc"), zone: zone, now: when("2027-01-04T01:00:00Z"))
    #expect(l.payload(zone).days == [.init(date: "2027-01-04", minutes: 8)])
    l.look(account: list("pqrstxyabc"), zone: zone, now: when("2027-01-04T01:05:00Z")) // five skipped through in five minutes
    #expect(l.payload(zone).days == [.init(date: "2027-01-04", minutes: 13)])
    l.look(account: list("yabc"), zone: zone, now: when("2027-01-04T02:00:00Z")) // an old list
    l.look(account: list("pqrstxyabc"), zone: zone, now: when("2027-01-04T03:00:00Z")) // and right again: nothing new
    #expect(l.payload(zone).days == [.init(date: "2027-01-04", minutes: 13)])
    // The library's own count of the same day: the larger, not both.
    l.look([.init(id: 1, plays: 5, seconds: 600, last: when("2027-01-04T03:10:00Z"))], zone: zone, now: when("2027-01-04T04:00:00Z"))
    #expect(l.payload(zone).days == [.init(date: "2027-01-04", minutes: 20)])
    // Seen the next day: shared between the two. Midnight in Tokyo is 15:00 UTC.
    l.look(account: list("fgpqrst"), zone: zone, now: when("2027-01-05T03:00:00Z"))
    #expect(l.payload(zone).days == [.init(date: "2027-01-04", minutes: 20), .init(date: "2027-01-05", minutes: 4)])
    #expect(try JSONDecoder().decode(Listening.self, from: JSONEncoder().encode(l)) == l)
    // What version 1.1 saved still opens.
    let old = try JSONSerialization.jsonObject(with: JSONEncoder().encode(l)) as! [String: Any]
    #expect(try JSONDecoder().decode(Listening.self, from: JSONSerialization.data(withJSONObject: old.filter { $0.key != "account" })).account == nil)
    #expect(!String(decoding: try JSONEncoder().encode(l.payload(zone)), as: UTF8.self).contains("songs"))
}

@Test func aCountryAloneSaysNoTown() throws {
    let e = Extras(location: .init(city: nil, countryCode: "GB", timezone: "Europe/London", at: "2027-01-04T00:00:00Z"))
    #expect(!String(decoding: try JSONEncoder().encode(e), as: UTF8.self).contains("city"))
}

@Test func topSongIsSteady() {
    #expect(Make.topSong([("B", "x", 9), ("A", "x", 9), ("C", "x", 2), ("", "x", 50), ("D", "", 50)]) == .init(track: "A", artist: "x", plays: 9))
    #expect(Make.topSong([("A", "x", 0)]) == nil)
}

@Test func extrasSayOnlyWhatTheyHold() throws {
    let keys = { (e: Extras) in try JSONSerialization.jsonObject(with: JSONEncoder().encode(e)) as! [String: [String: Any]] }
    #expect(try keys(Extras(music: .init(at: "x", year: .init(year: 2027, song: nil, artists: []))))["music"]!.keys.sorted() == ["at", "year"])
    #expect(try keys(Extras(music: .init(at: "x", account: [])))["music"]!.keys.sorted() == ["account", "at"])
    #expect(try keys(Extras(heart: .init(at: "x", latest: nil, peaks: [.init(year: 2027, bpm: 150)])))["heart"]!.keys.sorted() == ["at", "peaks"])
}

@Test func mostPlayedIsThisYearsOnly() throws {
    func song(_ id: UInt64, _ plays: Int, _ last: String, store: String = "") -> Listening.Song { .init(id: id, plays: plays, seconds: 240, last: when(last), store: store, track: "T\(id)", artist: "A\(id)") }
    func list(_ ids: [String]) -> [Listening.Account.Song] { ids.map { .init(id: $0, seconds: 240, track: "T\($0)", artist: "A\($0)") } }
    var l = Listening(first: [song(1, 90, "2026-12-30T10:00:00Z"), song(2, 3, "2026-12-30T10:00:00Z", store: "2")], now: when("2026-12-31T00:00:00Z"))
    l.look([song(1, 95, "2026-12-31T10:00:00Z")], zone: utc, now: when("2026-12-31T12:00:00Z"))
    #expect(l.most(utc, now: when("2026-12-31T12:00:00Z"))?.song == .init(track: "T1", artist: "A1", plays: 5)) // not ninety-five
    let now = when("2027-01-02T12:00:00Z")
    #expect(l.most(utc, now: now) == nil) // nothing yet this year
    l.look([song(2, 4, "2027-01-01T10:00:00Z", store: "2")], zone: utc, now: when("2027-01-01T12:00:00Z"))
    #expect(l.most(utc, now: now) == nil) // one play isn't a "most"
    l.look(account: list(["9"]), zone: utc, now: when("2027-01-01T12:00:00Z"))
    l.look(account: list(["2", "9"]), zone: utc, now: when("2027-01-01T13:00:00Z")) // the same play, seen the other way
    #expect(l.most(utc, now: now) == nil)
    l.look([song(2, 6, "2027-01-02T10:00:00Z", store: "2")], zone: utc, now: now)
    #expect(l.most(utc, now: now) == .init(year: 2027, song: .init(track: "T2", artist: "A2", plays: 3), artists: [.init(name: "A2", plays: 3)]))
    #expect(try JSONDecoder().decode(Listening.self, from: JSONEncoder().encode(l)) == l)
    // What version 1.3 saved still opens.
    let saved = try JSONSerialization.jsonObject(with: JSONEncoder().encode(l)) as! [String: Any]
    let old = try JSONDecoder().decode(Listening.self, from: JSONSerialization.data(withJSONObject: saved.filter { !["year", "played"].contains($0.key) }))
    #expect(old.most(utc, now: now) == nil && old.plays == l.plays)
}
