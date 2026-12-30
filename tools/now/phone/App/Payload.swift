import Foundation

/// What is sent to /now/ingest. City and country only: there is nowhere to put a coordinate.
struct Payload: Codable, Equatable {
    struct Place: Codable, Equatable { var city, countryCode, timezone, at: String }
    struct Day: Codable, Equatable { var date: String; var steps: Int }
    struct Steps: Codable, Equatable { var asOf, timezone: String; var replace: Bool?; var days: [Day] }
    struct Song: Codable, Equatable { var track, artist: String; var album, storeId, playedAt: String? }
    struct Artist: Codable, Equatable { var name: String; var plays: Int }
    struct Music: Codable, Equatable { var at: String; var playing: Song?; var recent: [Song]; var topArtists: [Artist] }
    struct UpTo: Codable, Equatable { var text: String; var items: [String] }

    var location: Place?
    var steps: Steps?
    var music: Music?
    var upTo: UpTo?
    var isEmpty: Bool { location == nil && steps == nil && music == nil && upTo == nil }
}

enum Make {
    static func time(_ d: Date) -> String { d.formatted(.iso8601) }

    static func date(_ d: Date, _ zone: TimeZone) -> String {
        d.formatted(Date.ISO8601FormatStyle(timeZone: zone).year().month().day())
    }

    /// Tokyo's wards come back as cities of their own; the page wants "Tokyo".
    static func city(_ name: String, country: String, zone: String, address: String) -> String {
        country == "JP" && address.range(of: #"\bTokyo\b"#, options: .regularExpression) != nil ? "Tokyo" : name
    }

    /// Faster than any train: in a plane, and the country below isn't a visit.
    static func isFlying(metresPerSecond: Double) -> Bool { metresPerSecond > 95 }

    /// The last nine days, or everything since just before 1 January for a full send.
    static func start(full: Bool, now: Date, calendar: Calendar) -> Date {
        let today = calendar.startOfDay(for: now)
        let from = full ? calendar.dateInterval(of: .year, for: now)!.start : today
        return calendar.date(byAdding: .day, value: full ? -7 : -8, to: from)!
    }

    static func items(_ text: String) -> [String] {
        text.split(whereSeparator: \.isNewline).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }.prefix(10).map { String($0.prefix(120)) }
    }

    static func topArtists(_ plays: [(artist: String, count: Int)]) -> [Payload.Artist] {
        Dictionary(plays.map { ($0.artist, $0.count) }, uniquingKeysWith: +).filter { $0.value > 0 && !$0.key.isEmpty }
            .map { Payload.Artist(name: String($0.key.prefix(200)), plays: $0.value) }
            .sorted { ($0.plays, $1.name) > ($1.plays, $0.name) }.prefix(10).map { $0 }
    }

    /// nil when the address isn't one a token should be sent to.
    static func endpoint(_ site: String) -> URL? {
        let s = site.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let u = URL(string: s.contains("://") ? s : "https://" + s), let host = u.host() else { return nil }
        guard u.scheme == "https" || (u.scheme == "http" && host == "localhost") else { return nil }
        return URL(string: "/now/ingest", relativeTo: u)?.absoluteURL
    }
}
