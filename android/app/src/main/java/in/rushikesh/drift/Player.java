package in.rushikesh.drift;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.*;
import java.io.InputStream;
import android.media.MediaPlayer;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.AudioFocusRequest;
import android.util.Log;

public final class Player extends Activity {
    private WebView game;
    private MediaPlayer music;
    private AudioAttributes attrs;
    private int currentTrack;
    private boolean foreground, focused, loaded;
    private int volume;
    private AudioManager audio;
    private AudioFocusRequest focusRequest;

    private void updateMusic() {
        if (music == null) return;
        if (foreground && volume > 0) {
            if (!focused) focused = audio.requestAudioFocus(focusRequest) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
            if (focused) {
                float level = volume * 0.008f;
                music.setVolume(level, level);
                if (!music.isPlaying()) music.start();
            }
        } else {
            if (music.isPlaying()) music.pause();
            if (focused) audio.abandonAudioFocusRequest(focusRequest);
            focused = false;
        }
    }
    private void initAudio() {
        audio = (AudioManager)getSystemService(AUDIO_SERVICE);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_GAME)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build();
        focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
            .setAudioAttributes(attrs).setOnAudioFocusChangeListener(change -> {
                if (music == null) return;
                focused = change == AudioManager.AUDIOFOCUS_GAIN;
                if (!focused) {
                    if (music.isPlaying()) music.pause();
                    game.evaluateJavascript("window.driftFocus && window.driftFocus(false)", null);
                } else if (foreground) {
                    game.evaluateJavascript("window.driftFocus && window.driftFocus(true)", null);
                    updateMusic();
                }
            }).build();
        selectTrack(R.raw.sunset);
    }
    private void selectTrack(int track) {
        if (music != null && currentTrack == track) return;
        MediaPlayer next = MediaPlayer.create(this, track, attrs, AudioManager.AUDIO_SESSION_ID_GENERATE);
        if (next == null) return;
        if (music != null) music.release();
        music = next;
        currentTrack = track;
        {
            music.setLooping(true);
            music.setOnErrorListener((mp,what,extra) -> {
                Log.w("DriftAudio","Player error " + what + "/" + extra);
                mp.release();
                if (music == mp) music = null;
                return true;
            });
            updateMusic();
        }
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(128);
        game = new WebView(this);
        game.setBackgroundColor(0xff1273d6);
        game.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings settings = game.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setDomStorageEnabled(true);
        settings.setJavaScriptEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        initAudio();
        game.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage message) {
                String line = message.message();
                if (line.startsWith("DriftFrame:") && line.length()<200 && line.matches("[a-zA-Z0-9 .:=_-]+")) {
                    Log.i("DriftFrame",line.substring(11));
                } else if (line.equals("DriftTrack:classic") || line.equals("DriftTrack:sunset")) {
                    selectTrack(line.endsWith("classic") ? R.raw.ride : R.raw.sunset);
                } else if (line.matches("DriftMusic:[0-9]{1,3}")) {
                    volume = Math.min(100,Integer.parseInt(line.substring(11)));
                    updateMusic();
                } else if (line.equals("DriftReady")) {
                    loaded=true;
                    Log.i("DriftFrame","ready nativeMusic=" + (music != null));
                } else if (message.messageLevel()==ConsoleMessage.MessageLevel.ERROR) {
                    Log.w("DriftFrame","Web error at line " + message.lineNumber());
                }
                return true;
            }
        });
        game.setWebViewClient(new Local(this));
        setContentView(game);
        game.loadUrl(Local.ROOT + "index.html" + (getIntent().getBooleanExtra("metrics", false) ? "#metrics" : ""));
    }
    @Override public void onWindowFocusChanged(boolean yes) {
        super.onWindowFocusChanged(yes);
        if (yes) getWindow().getDecorView().setSystemUiVisibility(5894);
    }
    @Override public void onBackPressed() {
        if (!loaded) { finish(); return; }
        game.evaluateJavascript("window.driftBack ? window.driftBack() : location.assign('driftapp://exit')", null);
    }
    @Override public void onPause() {
        foreground=false;
        updateMusic();
        game.evaluateJavascript("window.driftSleep && window.driftSleep()", null);
        game.onPause();
        super.onPause();
    }
    @Override public void onResume() {
        super.onResume();
        foreground=true;
        game.onResume();
        updateMusic();
        game.evaluateJavascript("window.driftWake && window.driftWake()", null);
    }
    @Override public void onDestroy() {
        if (music != null) { music.release(); music=null; }
        if (focused) audio.abandonAudioFocusRequest(focusRequest);
        game.destroy();
        super.onDestroy();
    }
}

final class Local extends WebViewClient {
    static final String ROOT = "https://appassets.androidplatform.net/";
    private Activity owner;
    public Local(Activity owner) { this.owner = owner; }
    @Override public WebResourceResponse shouldInterceptRequest(WebView view, String url) {
        if (!url.startsWith(ROOT)) return null;
        String path = Uri.parse(url).getPath();
        if (path == null || path.length() < 2) return null;
        path = path.substring(1);
        if (path.contains("..")) return null;
        String type = "application/octet-stream";
        if (path.endsWith(".js")) type = "text/javascript";
        if (path.endsWith(".html")) type = "text/html";
        if (path.endsWith(".css")) type = "text/css";
        if (path.endsWith(".json")) type = "application/json";
        if (path.endsWith(".webp")) type = "image/webp";
        if (path.endsWith(".png")) type = "image/png";
        if (path.endsWith(".jpg")) type = "image/jpeg";
        if (path.endsWith(".ttf")) type = "font/ttf";
        if (path.endsWith(".wav")) type = "audio/wav";
        try {
            InputStream file = owner.getAssets().open(path);
            return new WebResourceResponse(type, null, file);
        } catch (Exception missing) { return null; }
    }
    @Override public boolean shouldOverrideUrlLoading(WebView view, String url) {
        if (url.equals(ROOT+"index.html") || url.startsWith(ROOT+"index.html#")) return false;
        if (url.equals("driftapp://exit")) owner.finish();
        if (url.equals("https://ko-fi.com/somnathmahanta") || url.equals("https://x.com/SomnathMhnta")) {
            try { owner.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); }
            catch (Exception noBrowser) { return true; }
        }
        return true;
    }
    @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
        owner.recreate();
        return true;
    }
}
