import Foundation

struct Reference: Decodable {
    struct Topic: Decodable {
        let id: String
        let terms: [String]
        let ids: [Int]
    }
    struct Query: Decodable {
        let query: String
        let ids: [Int]
        let topics: [String]
    }
    let topics: [Topic]
    let queries: [Query]
}

let library = try KaomojiLibrary()
let data = try Data(contentsOf: Bundle.main.bundleURL.appendingPathComponent("reference.json"))
let reference = try JSONDecoder().decode(Reference.self, from: data)
var errors = 0
var keys = 0
for topic in reference.topics {
    for term in topic.terms {
        let matches = library.search(query: term, topic: topic.id)
        if matches.map(\.id) != topic.ids || matches.contains(where: { $0.topic.id != topic.id }) {
            errors += 1
            if errors <= 15 { print(topic.id, term, matches.count, topic.ids.count) }
        }
        keys += 1
    }
}
for query in reference.queries {
    let matches = library.search(query: query.query)
    if matches.map(\.id) != query.ids || matches.map(\.topic.id) != query.topics {
        errors += 1
        print("Global query mismatch", query.query, matches.count, query.ids.count)
    }
}
print("Web and native search:", reference.topics.count, "topics,", keys, "topic terms,",
      reference.queries.count, "global queries,", errors, "mismatches")
if errors > 0 { exit(1) }
