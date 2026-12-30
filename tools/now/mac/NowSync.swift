// A small background app: reads calendar times (no titles, no names) and runs sync.mjs.
// It exists so macOS can give calendar access to this one app instead of to Terminal or Node.
import EventKit
import Foundation

struct Event: Encodable {
    let uid: String?, start: Double, end: Double, allDay: Bool, declined: Bool, cancelled: Bool, others: Int
}

func info(_ key: String) -> String { Bundle.main.object(forInfoDictionaryKey: key) as? String ?? "" }

func calendarEvents() async -> [Event]? {
    let store = EKEventStore()
    guard (try? await store.requestFullAccessToEvents()) == true else { return nil }
    let now = Date(), year = Calendar.current.dateInterval(of: .year, for: now)!.start
    let from = year.addingTimeInterval(-8 * 86400)
    return store.events(matching: store.predicateForEvents(withStart: from, end: now, calendars: nil)).map { e in
        let people = e.attendees ?? []
        let me = people.first(where: \.isCurrentUser)
        let human: (EKParticipant) -> Bool = { $0.participantType != .room && $0.participantType != .resource }
        var others = Set(people.filter { !$0.isCurrentUser && human($0) && $0.participantStatus != .declined }.map(\.url))
        if !people.isEmpty, let host = e.organizer, !host.isCurrentUser, human(host), host.participantStatus != .declined { others.insert(host.url) }
        return Event(uid: e.calendarItemExternalIdentifier, start: e.startDate.timeIntervalSince1970 * 1000,
                     end: e.endDate.timeIntervalSince1970 * 1000, allDay: e.isAllDay,
                     declined: me?.participantStatus == .declined, cancelled: e.status == .canceled, others: others.count)
    }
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
