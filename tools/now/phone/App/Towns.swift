import Foundation

/// The towns in the site's own table. Anything finer, such as a village or a part of a city, never leaves this phone.
/// The same rules as town() in netlify/functions/now-lib/towns.mjs, which checks again when it arrives.
enum Towns {
    private static let listed: [String: Set<String>] = {
        guard let file = Bundle.main.url(forResource: "cities", withExtension: "json"), let data = try? Data(contentsOf: file),
              let all = try? JSONDecoder().decode([String: [String: [Double]]].self, from: data) else { return [:] } // no table: only countries are sent
        return all.mapValues { Set($0.keys) }
    }()

    static func plain(_ s: String) -> String {
        let bare = String(String.UnicodeScalarView(s.decomposedStringWithCanonicalMapping.unicodeScalars.filter {
            ![.nonspacingMark, .spacingMark, .enclosingMark].contains($0.properties.generalCategory)
        }))
        return bare.lowercased().replacing(/[^\p{L}\p{N}]+/, with: " ").trimmingCharacters(in: .whitespaces)
    }

    /// "Camden, London" is London. A name that isn't in the table is nil.
    static func town(_ name: String?, country: String) -> String? {
        let parts = (name ?? "").split(separator: ",").map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
        func known(_ s: String) -> Bool { listed[country]?.contains(plain(s)) ?? false }
        if country == "GB", parts.contains(where: { plain($0) == "city of westminster" }) { return "London" }
        if parts.count > 1, let last = parts.last, known(last) { return last }
        return parts.first.flatMap { known($0) ? $0 : nil }
    }
}
