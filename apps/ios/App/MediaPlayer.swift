import AVFoundation
import Foundation
import Observation

struct Track: Decodable, Identifiable {
    let id: String
    let title: String
    let artist: String?
    let mediaType: String
    let streamUrl: String
}

enum PlayerError: LocalizedError {
    case invalidServer, libraryUnavailable, emptyLibrary, invalidStream

    var errorDescription: String? {
        switch self {
        case .invalidServer: "請輸入 Tailscale 伺服器的 HTTPS 網址。"
        case .libraryUnavailable: "無法讀取媒體庫。請確認 iPhone 已連上 Tailscale。"
        case .emptyLibrary: "媒體庫沒有可播放的音訊。"
        case .invalidStream: "音訊串流網址無效。"
        }
    }
}

@MainActor
@Observable
final class MediaPlayer {
    static let shared = MediaPlayer()

    private(set) var server: URL?
    private(set) var tracks: [Track] = []
    private(set) var current: Track?
    private let player = AVPlayer()
    private let settings = UserDefaults.standard
    private var loading: Task<[Track], Error>?
    private var libraryRevision = 0
    private var commandRevision = 0

    private init() {
        server = settings.string(forKey: "mediaServer").flatMap { URL(string: $0) }
    }

    func connect(_ address: String) async throws {
        guard let url = URL(string: address.trimmingCharacters(in: .whitespacesAndNewlines)),
              url.scheme == "https", url.host != nil, url.user == nil, url.password == nil,
              url.query == nil, url.fragment == nil, url.path.isEmpty || url.path == "/" else {
            throw PlayerError.invalidServer
        }

        let newTracks = try await fetchTracks(from: url)
        libraryRevision += 1
        commandRevision += 1
        loading?.cancel()
        loading = nil
        if server != url {
            player.replaceCurrentItem(with: nil)
            current = nil
            settings.removeObject(forKey: "selectedTrack")
        }
        server = url
        settings.set(url.absoluteString, forKey: "mediaServer")
        tracks = newTracks
    }

    func select(_ track: Track) throws {
        commandRevision += 1
        try start(track)
    }

    private func start(_ track: Track) throws {
        guard let server,
              track.streamUrl.hasPrefix("/api/songs/"),
              let url = URL(string: track.streamUrl, relativeTo: server)?.absoluteURL,
              url.host == server.host, url.port == server.port, url.scheme == server.scheme else {
            throw PlayerError.invalidStream
        }
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playback)
        try session.setActive(true)
        player.replaceCurrentItem(with: AVPlayerItem(url: url))
        current = track
        settings.set(track.id, forKey: "selectedTrack")
        player.play()
    }

    func perform(_ action: PlaybackAction) async throws {
        if action == .play || action == .pause { commandRevision += 1 }
        let revision = commandRevision
        if action == .pause {
            player.pause()
            return
        }
        if action == .play, player.currentItem != nil {
            try AVAudioSession.sharedInstance().setActive(true)
            if let item = player.currentItem, item.duration.isNumeric,
               player.currentTime() >= item.duration {
                _ = await player.seek(to: .zero)
                guard revision == commandRevision else { return }
            }
            player.play()
            return
        }

        try await loadIfNeeded()
        guard revision == commandRevision else { return }
        guard !tracks.isEmpty else { throw PlayerError.emptyLibrary }
        let selectedID = current?.id ?? settings.string(forKey: "selectedTrack")
        let index = tracks.firstIndex { $0.id == selectedID }
        let target: Int
        switch action {
        case .play: target = index ?? 0
        case .previous: target = index.map { max($0 - 1, 0) } ?? 0
        case .next: target = index.map { min($0 + 1, tracks.count - 1) } ?? 0
        case .pause: return
        }
        try start(tracks[target])
    }

    func loadIfNeeded() async throws {
        guard tracks.isEmpty else { return }
        guard let server else { throw PlayerError.invalidServer }
        let revision = libraryRevision
        if loading == nil {
            loading = Task { try await fetchTracks(from: server) }
        }
        guard let request = loading else { return }
        defer {
            if libraryRevision == revision { loading = nil }
        }
        let result = try await request.value
        if libraryRevision == revision { tracks = result }
    }

    private func fetchTracks(from server: URL) async throws -> [Track] {
        let endpoint = server.appending(path: "api/songs")
        let request = URLRequest(url: endpoint, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        do {
            let (data, response) = try await URLSession.shared.data(for: request)
            guard (response as? HTTPURLResponse)?.statusCode == 200 else {
                throw PlayerError.libraryUnavailable
            }
            return try JSONDecoder().decode([Track].self, from: data).filter { $0.mediaType == "audio" }
        } catch is CancellationError {
            throw CancellationError()
        } catch {
            throw PlayerError.libraryUnavailable
        }
    }
}
