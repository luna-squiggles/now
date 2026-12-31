// A small background app: reads calendar times (no titles, no names) and runs sync.mjs.
// It exists so macOS can give calendar access to this one app instead of to Terminal or Node.
import EventKit
import Foundation

struct Event: Encodable {
    let uid: String?, start: Double, end: Double, allDay: Bool, declined: Bool, cancelled: Bool, others: Int
}

func info(_ key: String) -> String { Bundle.main.object(forInfoDictionaryKey: key) as? String ?? "" }

/// `from` says how far back these go, in milliseconds like the rest.
struct Found: Encodable { let from: Double, events: [Event] }

func calendarEvents() async -> Found? {
    let store = EKEventStore()
    guard (try? await store.requestFullAccessToEvents()) == true else { return nil }
    // From the first year on the page, so last year's meetings can still be counted next year.
    let now = Date(), calendar = Calendar(identifier: .gregorian), thisYear = calendar.component(.year, from: now)
    let firstYear = min(Int(info("NowFirstYear")) ?? thisYear, thisYear)
    func start(_ year: Int) -> Date { calendar.date(from: DateComponents(year: year, month: 1, day: 1))! }
    let from = start(firstYear).addingTimeInterval(-8 * 86400)
    var found: [EKEvent] = []
    for year in firstYear...thisYear { // a year at a time: EventKit quietly stops after four
        let first = year == firstYear ? from : start(year), last = min(now, start(year + 1))
        found += store.events(matching: store.predicateForEvents(withStart: first, end: last, calendars: nil))
            .filter { $0.startDate >= first && ($0.startDate < last || year == thisYear) } // one running over New Year is in both
    }
    return Found(from: from.timeIntervalSince1970 * 1000, events: found.map { e in
        let people = e.attendees ?? []
        let me = people.first(where: \.isCurrentUser)
        let human: (EKParticipant) -> Bool = { $0.participantType != .room && $0.participantType != .resource }
        var others = Set(people.filter { !$0.isCurrentUser && human($0) && $0.participantStatus != .declined }.map(\.url))
        if !people.isEmpty, let host = e.organizer, !host.isCurrentUser, human(host), host.participantStatus != .declined { others.insert(host.url) }
        return Event(uid: e.calendarItemExternalIdentifier, start: e.startDate.timeIntervalSince1970 * 1000,
                     end: e.endDate.timeIntervalSince1970 * 1000, allDay: e.isAllDay,
                     declined: me?.participantStatus == .declined, cancelled: e.status == .canceled, others: others.count)
    })
}

let events = await calendarEvents()
let node = Process(), input = Pipe()
node.executableURL = URL(fileURLWithPath: info("NowNode"))
node.arguments = [info("NowSync")] + (events == nil ? [] : ["--calendar"]) + CommandLine.arguments.dropFirst().filter { $0 == "--dry-run" }
node.standardInput = input
try node.run()
if let events { try? input.fileHandleForWriting.write(contentsOf: JSONEncoder().encode(events)) }
try? input.fileHandleForWriting.close()
node.waitUntilExit()
if events == nil { FileHandle.standardError.write(Data("meetings: no calendar access\n".utf8)) }
exit(node.terminationStatus)
