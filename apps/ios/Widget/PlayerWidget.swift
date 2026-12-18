import AppIntents
import SwiftUI
import WidgetKit

struct PlayerEntry: TimelineEntry {
    let date = Date()
}

struct PlayerTimeline: TimelineProvider {
    func placeholder(in context: Context) -> PlayerEntry { PlayerEntry() }

    func getSnapshot(in context: Context, completion: @escaping (PlayerEntry) -> Void) {
        completion(PlayerEntry())
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<PlayerEntry>) -> Void) {
        completion(Timeline(entries: [PlayerEntry()], policy: .never))
    }
}

@main
struct PlayerWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "PlaybackControls", provider: PlayerTimeline()) { _ in
            HStack(spacing: 8) {
                control(.previous, "backward.end.fill", "上一首")
                control(.play, "play.fill", "播放")
                control(.pause, "pause.fill", "暫停")
                control(.next, "forward.end.fill", "下一首")
            }
            .containerBackground(Color(red: 1, green: 0.91, blue: 0.93), for: .widget)
        }
        .configurationDisplayName("個人媒體播放器")
        .description("直接從主畫面播放、暫停和切歌。")
        .supportedFamilies([.systemMedium])
    }

    private func control(_ action: PlaybackAction, _ icon: String, _ label: LocalizedStringKey) -> some View {
        Button(intent: PlaybackIntent(action)) {
            Image(systemName: icon)
                .font(.title3)
                .frame(maxWidth: .infinity, minHeight: 44)
                .background(.white.opacity(0.65), in: Capsule())
        }
        .buttonStyle(.plain)
        .foregroundStyle(Color(red: 0.30, green: 0.13, blue: 0.21))
        .accessibilityLabel(Text(label))
    }
}
