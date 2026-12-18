import AppIntents

enum PlaybackAction: String, AppEnum {
    case previous, play, pause, next

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "播放操作"
    static let caseDisplayRepresentations: [Self: DisplayRepresentation] = [
        .previous: "上一首", .play: "播放", .pause: "暫停", .next: "下一首"
    ]
}

struct PlaybackIntent: AudioPlaybackIntent {
    static let title: LocalizedStringResource = "控制媒體播放"
    static let openAppWhenRun = false

    @Parameter(title: "操作")
    var action: PlaybackAction

    init() {}

    init(_ action: PlaybackAction) {
        self.action = action
    }

    @MainActor
    func perform() async throws -> some IntentResult {
        #if !WIDGET_EXTENSION
        try await MediaPlayer.shared.perform(action)
        #endif
        return .result()
    }
}
