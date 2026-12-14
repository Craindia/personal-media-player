import SwiftUI

@main
struct PersonalMediaPlayerApp: App {
    var body: some Scene {
        WindowGroup { PlayerScreen() }
    }
}

struct PlayerScreen: View {
    private let player = MediaPlayer.shared
    @State private var address = ""
    @State private var status = ""
    @State private var connecting = false

    var body: some View {
        NavigationStack {
            List {
                Section("媒體伺服器") {
                    TextField("https://你的主機.ts.net", text: $address)
                        .keyboardType(.URL)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    Button("連線並更新媒體庫") {
                        connecting = true
                        Task {
                            defer { connecting = false }
                            await report { try await player.connect(address) }
                        }
                    }
                    .disabled(connecting)
                    if !status.isEmpty { Text(status).foregroundStyle(.secondary) }
                }

                Section(player.current?.title ?? "尚未選擇曲目") {
                    HStack {
                        playbackButton(.previous, "backward.end.fill", "上一首")
                        playbackButton(.play, "play.fill", "播放")
                        playbackButton(.pause, "pause.fill", "暫停")
                        playbackButton(.next, "forward.end.fill", "下一首")
                    }
                    .buttonStyle(.borderless)
                }

                Section("音訊") {
                    ForEach(player.tracks) { track in
                        Button {
                            Task { await report { try player.select(track) } }
                        } label: {
                            VStack(alignment: .leading) {
                                Text(track.title)
                                if let artist = track.artist {
                                    Text(artist).font(.caption).foregroundStyle(.secondary)
                                }
                            }
                        }
                    }
                }
            }
            .navigationTitle("個人媒體播放器")
            .task {
                address = player.server?.absoluteString ?? ""
                if player.server != nil { await report { try await player.loadIfNeeded() } }
            }
        }
    }

    private func playbackButton(_ action: PlaybackAction, _ icon: String, _ label: String) -> some View {
        Button {
            Task { await report { try await player.perform(action) } }
        } label: {
            Image(systemName: icon).frame(maxWidth: .infinity, minHeight: 44)
        }
        .accessibilityLabel(label)
    }

    @MainActor
    private func report(_ action: () async throws -> Void) async {
        do {
            try await action()
            status = ""
        } catch {
            status = error.localizedDescription
        }
    }
}
