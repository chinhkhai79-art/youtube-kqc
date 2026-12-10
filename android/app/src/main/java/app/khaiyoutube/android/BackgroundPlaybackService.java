package app.khaiyoutube.android;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.ResultReceiver;

import java.io.IOException;

public final class BackgroundPlaybackService extends Service {
    static final String START = "app.khaiyoutube.android.BACKGROUND_START";
    static final String RECEIVER = "playbackReceiver";
    static final int PLAYING = 1;
    static final int STOPPED = 2;
    static final int FAILED = 3;
    private static final String TOGGLE = "app.khaiyoutube.android.BACKGROUND_TOGGLE";
    private static final String STOP = "app.khaiyoutube.android.BACKGROUND_STOP";
    private static final String CHANNEL = "background-playback";
    private static final int NOTIFICATION = 42;
    private MediaSession session;
    private MediaPlayer player;
    private ResultReceiver receiver;
    private boolean prepared;
    private String title = "Khai-Youtube";

    @Override
    public void onCreate() {
        super.onCreate();
        getSystemService(NotificationManager.class).createNotificationChannel(
            new NotificationChannel(CHANNEL, "Phát nền", NotificationManager.IMPORTANCE_LOW));
        session = new MediaSession(this, "Khai-Youtube");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { setPlaying(true); }
            @Override public void onPause() { setPlaying(false); }
            @Override public void onStop() { stopSelf(); }
            @Override public void onSeekTo(long position) {
                if (prepared) {
                    player.seekTo(position, MediaPlayer.SEEK_CLOSEST);
                    refreshPlayback();
                }
            }
        });
        session.setActive(true);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || STOP.equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (TOGGLE.equals(intent.getAction())) {
            if (prepared) setPlaying(!player.isPlaying());
            return START_NOT_STICKY;
        }
        if (!START.equals(intent.getAction()) || intent.getData() == null) {
            stopSelf();
            return START_NOT_STICKY;
        }
        report(STOPPED);
        releasePlayer();
        if (android.os.Build.VERSION.SDK_INT >= 33) receiver = intent.getParcelableExtra(RECEIVER, ResultReceiver.class);
        else receiver = intent.getParcelableExtra(RECEIVER);
        title = intent.getStringExtra("title");
        if (title == null || title.trim().isEmpty()) title = "Khai-Youtube";
        startForeground(NOTIFICATION, notification(false));
        long resume = intent.getLongExtra("time", 0);
        try {
            player = new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MOVIE).build());
            player.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);
            player.setDataSource(this, intent.getData());
            player.setOnPreparedListener(media -> {
                if (media != player) return;
                prepared = true;
                session.setMetadata(new MediaMetadata.Builder()
                    .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                    .putLong(MediaMetadata.METADATA_KEY_DURATION, Math.max(0, media.getDuration())).build());
                long position = Math.min(resume, Math.max(0, media.getDuration() - 1));
                if (position > 0) {
                    media.setOnSeekCompleteListener(seeked -> {
                        if (seeked != player) return;
                        seeked.setOnSeekCompleteListener(null);
                        startPlayback();
                    });
                    media.seekTo(position, MediaPlayer.SEEK_CLOSEST);
                } else {
                    startPlayback();
                }
            });
            player.setOnCompletionListener(media -> stopSelf());
            player.setOnErrorListener((media, what, extra) -> { report(FAILED); stopSelf(); return true; });
            player.prepareAsync();
        } catch (IOException | RuntimeException ignored) {
            report(FAILED);
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    private void startPlayback() {
        try {
            setPlaying(true);
            report(PLAYING);
        } catch (RuntimeException ignored) {
            report(FAILED);
            stopSelf();
        }
    }

    private void report(int code) {
        if (receiver == null) return;
        receiver.send(code, null);
        if (code != PLAYING) receiver = null;
    }

    private void setPlaying(boolean playing) {
        if (!prepared || player == null) return;
        if (playing) player.start();
        else player.pause();
        refreshPlayback();
    }

    private void refreshPlayback() {
        boolean playing = prepared && player.isPlaying();
        long position = prepared ? player.getCurrentPosition() : 0;
        session.setPlaybackState(new PlaybackState.Builder()
            .setActions(PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_PLAY
                | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_STOP | PlaybackState.ACTION_SEEK_TO)
            .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, position, playing ? 1 : 0)
            .build());
        getSystemService(NotificationManager.class).notify(NOTIFICATION, notification(playing));
    }

    private Notification notification(boolean playing) {
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.khaiyoutube)
            .setContentTitle(title)
            .setContentText("Khai-Youtube · Phát nền")
            .setContentIntent(open)
            .setOngoing(playing)
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1))
            .addAction(new Notification.Action.Builder(playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
                playing ? "Tạm dừng" : "Phát", serviceAction(TOGGLE, 1)).build())
            .addAction(new Notification.Action.Builder(android.R.drawable.ic_menu_close_clear_cancel,
                "Dừng", serviceAction(STOP, 2)).build())
            .build();
    }

    private PendingIntent serviceAction(String action, int request) {
        return PendingIntent.getService(this, request, new Intent(this, BackgroundPlaybackService.class).setAction(action),
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private void releasePlayer() {
        prepared = false;
        if (player != null) {
            player.release();
            player = null;
        }
    }

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override
    public void onDestroy() {
        report(STOPPED);
        releasePlayer();
        session.release();
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }
}
