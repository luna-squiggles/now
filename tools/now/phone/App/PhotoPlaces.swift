import Foundation

/// Works out which city you were in on each day from where your photos were taken.
/// Positions stay on this phone: what is sent has nowhere to put one.
struct PhotoPlaces: Codable, Equatable {
    /// When and where one photo was taken. Nothing else about it is read.
    struct Snap { var date: Date, latitude: Double, longitude: Double, speed: Double = -1 }
    /// What Apple Maps calls a square of the map. No country means the sea, or nowhere it knows.
    struct Area: Codable, Equatable {
        var country: String?
        var city: String?
        var zone: String
    }

    var areas: [String: Area] = [:]
    var sent: [Payload.Photo] = []

    /// Squares of about five kilometres, so a thousand photos of one town are looked up once.
    static func square(_ s: Snap) -> String { "\(Int((s.latitude * 20).rounded(.down))),\(Int((s.longitude * 20).rounded(.down)))" }

    /// Names kept by an earlier version could be finer than a town.
    mutating func onlyTowns() { areas = areas.mapValues { a in var a = a; a.city = a.country.flatMap { Towns.town(a.city, country: $0) }; return a } }

    /// One photo in each square still to look up, the most photographed squares first.
    func unknown(_ snaps: [Snap]) -> [(square: String, snap: Snap)] {
        Dictionary(grouping: snaps.filter { !Make.isFlying(metresPerSecond: $0.speed) }, by: Self.square)
            .filter { areas[$0.key] == nil }
            .sorted { ($0.value.count, $1.key) > ($1.value.count, $0.key) }.map { ($0.key, $0.value[0]) }
    }

    /// Every place with at least two photos taken there on a date. One could be a picture somebody sent.
    func places(_ snaps: [Snap]) -> [Payload.Photo] {
        struct Seen { var times: Set<Date> = []; var first = Date.distantFuture }
        var cities: [Payload.Photo: Seen] = [:], countries: [Payload.Photo: Seen] = [:]
        for s in snaps where !Make.isFlying(metresPerSecond: s.speed) {
            guard let a = areas[Self.square(s)], let country = a.country, let zone = TimeZone(identifier: a.zone) else { continue }
            let whole = Payload.Photo(date: Make.date(s.date, zone), countryCode: country)
            countries[whole, default: Seen()].times.insert(s.date)
            countries[whole]!.first = min(countries[whole]!.first, s.date)
            guard let city = a.city else { continue }
            let here = Payload.Photo(date: whole.date, countryCode: country, city: city)
            cities[here, default: Seen()].times.insert(s.date)
            cities[here]!.first = min(cities[here]!.first, s.date)
        }
        var found = cities.filter { $0.value.times.count > 1 }
        // Two photos in one country but no one city: the country alone.
        for (whole, seen) in countries where seen.times.count > 1 && !found.keys.contains(where: { $0.date == whole.date && $0.countryCode == whole.countryCode }) { found[whole] = seen }
        return found.sorted { ($0.key.date, $0.value.first, $0.key.city ?? "") < ($1.key.date, $1.value.first, $1.key.city ?? "") }.map(\.key)
    }

    /// The days that differ from what the site has. A day with nothing in it now is left alone there.
    func unsent(_ places: [Payload.Photo]) -> [Payload.Photo] {
        let before = Dictionary(grouping: sent, by: \.date)
        return Dictionary(grouping: places, by: \.date).filter { before[$0.key] != $0.value }.sorted { $0.key < $1.key }.flatMap(\.value)
    }

    mutating func didSend(_ new: [Payload.Photo], all: Bool) {
        let days = Set(new.map(\.date))
        sent = ((all ? [] : sent.filter { !days.contains($0.date) }) + new)
    }
}
