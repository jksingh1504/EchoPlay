import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, TextInput, Pressable, ScrollView, Image, Alert,
  StyleSheet, SafeAreaView, StatusBar, Animated, Easing, Platform
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAudioPlayer, useAudioPlayerStatus, setAudioModeAsync } from 'expo-audio';
import * as Picker from 'expo-document-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { WebView } from 'react-native-webview';

const C = {
  bg: '#090910', surface: '#12121D', surface2: '#191927', surface3: '#222235',
  purple: '#A78BFA', purple2: '#7C3AED', pink: '#E879F9', text: '#F7F4FF',
  muted: '#9290A8', line: 'rgba(255,255,255,0.08)', green: '#9BE7C4'
};
const API_KEY = "AIzaSyAHe93HIfZsnrtcf4g86Pby5m2tI_GGzIE";

const formatTime = value => {
  const n = Math.max(0, Math.floor(value || 0));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
};

function IconButton({ name, onPress, size = 22, color = C.text, style }) {
  return <Pressable onPress={onPress} hitSlop={8} style={[styles.iconButton, style]}>
    <Ionicons name={name} size={size} color={color} />
  </Pressable>;
}
function Eyebrow({ children }) {
  return <Text style={styles.eyebrow}>{children}</Text>;
}
function SectionTitle({ title, action, onAction }) {
  return <View style={styles.sectionHeader}>
    <Text style={styles.sectionTitle}>{title}</Text>
    {action ? <Pressable onPress={onAction}><Text style={styles.sectionAction}>{action}</Text></Pressable> : null}
  </View>;
}
function EmptyState({ icon, title, subtitle, action, onAction }) {
  return <View style={styles.emptyState}>
    <View style={styles.emptyIcon}><Ionicons name={icon} size={28} color={C.purple} /></View>
    <Text style={styles.emptyTitle}>{title}</Text>
    <Text style={styles.emptySubtitle}>{subtitle}</Text>
    {action ? <Pressable onPress={onAction} style={styles.outlineButton}>
      <Ionicons name="add" color={C.text} size={18} /><Text style={styles.outlineButtonText}>{action}</Text>
    </Pressable> : null}
  </View>;
}


function GlassSurface({ children, style, intensity = 48 }) {
  return (
    <View style={[styles.glassSurface, style]}>
      <BlurView intensity={intensity} tint="dark" experimentalBlurMethod="dimezisBlurView" style={StyleSheet.absoluteFill} />
      <LinearGradient pointerEvents="none" colors={['rgba(255,255,255,0.085)', 'rgba(255,255,255,0.025)', 'rgba(116,75,190,0.055)']} locations={[0, 0.42, 1]} style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={styles.glassTopHighlight} />
      {children}
    </View>
  );
}

export default function App() {
  const [tab, setTab] = useState('Home');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [library, setLibrary] = useState([]);
  const [history, setHistory] = useState([]);
  const [track, setTrack] = useState(null);
  const [full, setFull] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [timer, setTimer] = useState(null);
  const [selectedVideo, setSelectedVideo] = useState(null);
  const [navWidth, setNavWidth] = useState(0);
  const player = useAudioPlayer(null, { updateInterval: 500 });
  const status = useAudioPlayerStatus(player);
  const pulse = useRef(new Animated.Value(0)).current;
  const tabAnim = useRef(new Animated.Value(1)).current;
  const navAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' }).catch(console.warn);
    AsyncStorage.multiGet(['library', 'history']).then(values => {
      try {
        setLibrary(JSON.parse(values[0][1] || '[]'));
        setHistory(JSON.parse(values[1][1] || '[]'));
      } catch (e) { console.warn('Could not restore listening data', e); }
    });
  }, []);

  useEffect(() => {
    if (!timer) return;
    const timeout = setTimeout(() => {
      player.pause();
      setTimer(null);
      Alert.alert('Sleep timer', 'Playback has been paused.');
    }, timer * 60000);
    return () => clearTimeout(timeout);
  }, [timer]);

  useEffect(() => {
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 1500, easing: Easing.inOut(Easing.ease), useNativeDriver: true })
    ]));
    animation.start();
    return () => animation.stop();
  }, [pulse]);

  const save = (key, value, setter) => {
    setter(value);
    AsyncStorage.setItem(key, JSON.stringify(value)).catch(console.warn);
  };
  const play = item => {
    setTrack(item);
    player.replace({ uri: item.uri });
    player.setActiveForLockScreen(true, { title: item.title, artist: 'Your library' });
    player.play();
    save('history', [item, ...history.filter(x => x.uri !== item.uri)].slice(0, 50), setHistory);
  };
  const importAudio = async () => {
    try {
      const result = await Picker.getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true });
      if (result.canceled) return;
      const asset = result.assets[0];
      const item = { title: asset.name, uri: asset.uri };
      save('library', [item, ...library.filter(x => x.uri !== asset.uri)], setLibrary);
      play(item);
    } catch (error) { Alert.alert('Import failed', String(error)); }
  };
  const search = async () => {
    if (query.trim().length < 2) {
      Alert.alert('Search', 'Enter at least 2 characters to search.');
      return;
    }
    if (!API_KEY) {
      Alert.alert('API key required', 'Add your YouTube API key before searching.');
      return;
    }
    setBusy(true);
    try {
      const url = 'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=25&q=' +
        encodeURIComponent(query.trim()) + '&key=' + encodeURIComponent(API_KEY);
      const response = await fetch(url);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || 'Search failed');
      setResults(data.items || []);
    } catch (error) { Alert.alert('Search failed', String(error)); }
    finally { setBusy(false); }
  };
  const openVideo = item => {
    const videoId = item?.id?.videoId;
    if (!videoId) return;
    setSelectedVideo({ id: videoId, title: item.snippet?.title || 'YouTube video', channel: item.snippet?.channelTitle || 'YouTube' });
  };
  const seek = delta => player.seekTo(Math.max(0, Math.min(status.duration || 0, (status.currentTime || 0) + delta)));
  const changeTab = next => {
    setSelectedVideo(null);
    setTab(next);
    const navIndex = ['Home', 'Search', 'Library', 'History'].indexOf(next);
    if (navIndex >= 0) Animated.spring(navAnim, { toValue: navIndex, speed: 18, bounciness: 6, useNativeDriver: true }).start();
    Animated.sequence([
      Animated.timing(tabAnim, { toValue: 0.96, duration: 80, useNativeDriver: true }),
      Animated.spring(tabAnim, { toValue: 1, speed: 20, bounciness: 5, useNativeDriver: true })
    ]).start();
  };
  const togglePlayback = () => status.playing ? player.pause() : player.play();
  const chooseTimer = () => Alert.alert('Sleep timer', 'Pause playback after', [
    ...[5, 15, 30, 45, 60].map(n => ({ text: n + ' minutes', onPress: () => setTimer(n) })),
    { text: 'Cancel timer', style: 'cancel' },
    { text: 'Turn off timer', onPress: () => setTimer(null) }
  ]);
  const cycleSpeed = () => {
    const next = speed >= 2 ? 1 : Math.round((speed + 0.25) * 100) / 100;
    setSpeed(next);
    player.setPlaybackRate(next);
  };

  const renderTrack = (item, index, compact = false) => (
    <GlassSurface key={item.uri + index} style={[styles.trackRow, compact && styles.trackRowCompact]} intensity={38}><Pressable onPress={() => play(item)} style={styles.glassCardPressable}>
      <View style={styles.trackArtwork}><Ionicons name="musical-note" size={21} color={C.purple} /></View>
      <View style={styles.trackMeta}>
        <Text numberOfLines={1} style={styles.trackTitle}>{item.title}</Text>
        <Text style={styles.trackSubtitle}>Local audio · Your library</Text>
      </View>
      <IconButton name="play" color={C.purple} size={20} onPress={() => play(item)} />
    </Pressable></GlassSurface>
  );

  const renderYoutube = item => (
    <Pressable key={item.id?.videoId} onPress={() => openVideo(item)} style={styles.youtubeRow}>
      <Image source={{ uri: item.snippet.thumbnails?.medium?.url }} style={styles.youtubeThumb} />
      <View style={styles.trackMeta}>
        <Text numberOfLines={2} style={styles.trackTitle}>{item.snippet.title}</Text>
        <Text numberOfLines={1} style={styles.trackSubtitle}>{item.snippet.channelTitle}</Text>
      </View>
      <Ionicons name="open-outline" color={C.muted} size={19} />
    </Pressable>
  );

  const renderHome = () => (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
      <View style={styles.welcomeRow}>
        <View><Eyebrow>YOUR SOUND, YOUR SPACE</Eyebrow><Text style={styles.pageTitle}>Good vibes only.</Text></View>
        <View style={styles.avatar}><Ionicons name="headset" size={21} color={C.purple} /></View>
      </View>
      <GlassSurface style={styles.heroCard} intensity={58}>
        <View style={styles.heroGlow} />
        <View style={styles.heroTop}><View style={styles.liveDot} /><Text style={styles.heroTag}>MADE FOR YOUR MOMENTS</Text></View>
        <Text style={styles.heroTitle}>Every mood.{ '\n' }Every moment.</Text>
        <Text style={styles.heroCopy}>Find something worth listening to.</Text>
        <Pressable style={styles.primaryButton} onPress={() => changeTab('Search')}>
          <Text style={styles.primaryButtonText}>Explore music</Text><Ionicons name="arrow-forward" size={17} color="#160D27" />
        </Pressable>
        <View style={styles.heroDisc}><View style={styles.discInner}><Ionicons name="musical-notes" size={38} color="#E9DFFF" /></View></View>
      </GlassSurface>
      <View style={styles.quickActions}>
        <GlassSurface style={styles.quickCard} intensity={42}><Pressable style={styles.quickCardContent} onPress={importAudio}>
          <View style={[styles.quickIcon, { backgroundColor: 'rgba(167,139,250,0.16)' }]}><Ionicons name="cloud-upload-outline" size={22} color={C.purple} /></View>
          <Text style={styles.quickTitle}>Import audio</Text><Text style={styles.quickCopy}>From your device</Text>
        </Pressable></GlassSurface>
        <GlassSurface style={styles.quickCard} intensity={42}><Pressable style={styles.quickCardContent} onPress={() => changeTab('Library')}>
          <View style={[styles.quickIcon, { backgroundColor: 'rgba(232,121,249,0.13)' }]}><Ionicons name="albums-outline" size={22} color={C.pink} /></View>
          <Text style={styles.quickTitle}>Your library</Text><Text style={styles.quickCopy}>{library.length} saved tracks</Text>
        </Pressable></GlassSurface>
      </View>
      <SectionTitle title="Recently played" action="See all" onAction={() => changeTab('History')} />
      {history.length ? history.slice(0, 4).map((item, i) => renderTrack(item, i, true)) :
        <EmptyState icon="radio-outline" title="Your soundtrack starts here" subtitle="Import an audio file and your recent listens will show up here." action="Import audio" onAction={importAudio} />}
      <View style={styles.infoNote}><Ionicons name="information-circle-outline" size={17} color={C.muted} /><Text style={styles.infoText}>YouTube videos play inside EchoPlay using the official embedded player. Background playback and lock-screen controls are available for imported local audio.</Text></View>
    </ScrollView>
  );

  const renderSearch = () => (
    <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scrollContent}>
      <Eyebrow>FIND YOUR NEXT FAVOURITE</Eyebrow>
      <Text style={styles.pageTitle}>Search</Text>
      <Text style={styles.pageSubtitle}>Look up tracks, artists and mixes on YouTube.</Text>
      <GlassSurface style={styles.searchBox} intensity={52}>
        <Ionicons name="search" color={C.purple} size={21} />
        <TextInput value={query} onChangeText={setQuery} onSubmitEditing={search}
          placeholder="What do you want to hear?" placeholderTextColor={C.muted}
          returnKeyType="search" style={styles.searchInput} />
        {query.length > 0 ? <IconButton name="close-circle" color={C.muted} onPress={() => { setQuery(''); setResults([]); }} /> : null}
        <Pressable onPress={search} style={styles.searchSubmit}><Ionicons name="arrow-forward" color="#160D27" size={19} /></Pressable>
      </GlassSurface>
      {busy ? <View style={styles.loading}><Ionicons name="musical-notes" size={24} color={C.purple} /><Text style={styles.loadingText}>Finding your sound…</Text></View> :
        results.length ? <><SectionTitle title="Search results" /><Text style={styles.resultHint}>Tap a result to open it on YouTube.</Text>{results.map(renderYoutube)}</> :
        <View style={styles.searchPrompt}><View style={styles.searchArt}><Ionicons name="sparkles" size={38} color={C.purple} /></View><Text style={styles.emptyTitle}>A world of music awaits</Text><Text style={styles.emptySubtitle}>Search YouTube to discover videos, live sessions and mixes.</Text></View>}
    </ScrollView>
  );

  const renderLibrary = () => (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
      <Eyebrow>ALL YOUR AUDIO IN ONE PLACE</Eyebrow><Text style={styles.pageTitle}>Your library</Text>
      <GlassSurface style={styles.librarySummary} intensity={58}>
        <View><Text style={styles.summaryNumber}>{library.length}</Text><Text style={styles.summaryLabel}>SAVED TRACKS</Text></View>
        <View style={styles.summaryDivider} />
        <View><Text style={styles.summaryNumber}>{history.length}</Text><Text style={styles.summaryLabel}>RECENT PLAYS</Text></View>
        <View style={styles.summaryDisc}><Ionicons name="disc-outline" size={35} color={C.purple} /></View>
      </GlassSurface>
      <GlassSurface style={styles.importBanner} intensity={48}><Pressable onPress={importAudio} style={styles.glassCardPressable}>
        <View style={styles.importIcon}><Ionicons name="add" color={C.text} size={24} /></View>
        <View style={{ flex: 1 }}><Text style={styles.quickTitle}>Add your music</Text><Text style={styles.trackSubtitle}>Import audio files from your device</Text></View>
        <Ionicons name="chevron-forward" color={C.muted} size={20} />
      </Pressable></GlassSurface>
      <SectionTitle title="All tracks" />
      {library.length ? library.map((item, i) => renderTrack(item, i)) :
        <EmptyState icon="albums-outline" title="Your library is waiting" subtitle="Bring your favourite audio files together in one place." action="Import audio" onAction={importAudio} />}
    </ScrollView>
  );

  const renderHistory = () => (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
      <Eyebrow>BACK TO THE GOOD PARTS</Eyebrow>
      <View style={styles.historyHeading}><View><Text style={styles.pageTitle}>Listening history</Text><Text style={styles.pageSubtitle}>{history.length} recently played tracks</Text></View>
        {history.length > 0 ? <IconButton name="trash-outline" color={C.muted} onPress={() => Alert.alert('Clear history?', 'This will remove your listening history.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Clear', style: 'destructive', onPress: () => save('history', [], setHistory) }])} /> : null}
      </View>
      {history.length ? history.map((item, i) => renderTrack(item, i)) :
        <EmptyState icon="time-outline" title="Nothing played yet" subtitle="Your recently played audio will be collected here." action="Explore library" onAction={() => changeTab('Library')} />}
    </ScrollView>
  );

  const renderPlayer = () => (
    <View style={styles.playerScreen}>
      <View style={styles.playerHeader}>
        <IconButton name="chevron-down" size={26} onPress={() => setFull(false)} />
        <View style={{ alignItems: 'center' }}><Eyebrow>NOW PLAYING</Eyebrow><Text style={styles.playerHeaderTitle}>From your library</Text></View>
        <IconButton name="ellipsis-horizontal" onPress={() => chooseTimer()} />
      </View>
      <View style={styles.albumWrap}>
        <Animated.View style={[styles.albumGlow, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.28, 0.65] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.08] }) }] }]} />
        <View style={styles.albumArt}>
          <View style={styles.albumRing}><View style={styles.albumCenter}><Ionicons name="musical-notes" size={62} color="#E8DFFF" /></View></View>
          <View style={styles.albumSparkle}><Ionicons name="sparkles" color="#E8DFFF" size={20} /></View>
        </View>
      </View>
      <View style={styles.playerTrackInfo}>
        <View style={{ flex: 1 }}><Text numberOfLines={2} style={styles.playerTrackTitle}>{track?.title || 'Unknown track'}</Text><Text style={styles.playerTrackArtist}>LOCAL AUDIO · ECHOPLAY</Text></View>
        <IconButton name="heart-outline" color={C.purple} size={25} onPress={() => Alert.alert('Your music', 'Favourite tracks are coming soon.')} />
      </View>
      <View style={styles.progressArea}>
        <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${status.duration ? Math.min(100, (status.currentTime / status.duration) * 100) : 0}%` }]} /></View>
        <View style={styles.timeLabels}><Text style={styles.timeText}>{formatTime(status.currentTime)}</Text><Text style={styles.timeText}>{formatTime(status.duration)}</Text></View>
      </View>
      <View style={styles.mainControls}>
        <IconButton name="play-skip-back" size={25} color={C.muted} onPress={() => seek(-15)} />
        <IconButton name="play-back" size={27} onPress={() => seek(-10)} />
        <Pressable onPress={togglePlayback} style={styles.playButton}><Ionicons name={status.playing ? 'pause' : 'play'} size={31} color="#160D27" style={!status.playing ? { marginLeft: 4 } : null} /></Pressable>
        <IconButton name="play-forward" size={27} onPress={() => seek(10)} />
        <IconButton name="play-skip-forward" size={25} color={C.muted} onPress={() => seek(15)} />
      </View>
      <View style={styles.playerTools}>
        <Pressable style={styles.toolChip} onPress={cycleSpeed}><Ionicons name="speedometer-outline" size={18} color={C.purple} /><Text style={styles.toolText}>{speed}× speed</Text></Pressable>
        <Pressable style={styles.toolChip} onPress={chooseTimer}><Ionicons name="moon-outline" size={18} color={C.purple} /><Text style={styles.toolText}>{timer ? `${timer} min timer` : 'Sleep timer'}</Text></Pressable>
      </View>
      <Text style={styles.backgroundHint}><Ionicons name="lock-closed-outline" size={13} color={C.muted} />  Background playback enabled for local audio</Text>
    </View>
  );

  const navItems = [
    { name: 'Home', icon: 'home-outline' },
    { name: 'Search', icon: 'search-outline' },
    { name: 'Library', icon: 'albums-outline' },
    { name: 'History', icon: 'time-outline' }
  ];

  const renderVideo = () => (
    <View style={styles.videoScreen}>
      <View style={styles.videoHeader}>
        <IconButton name="chevron-back" size={25} onPress={() => setSelectedVideo(null)} />
        <View style={styles.videoHeading}>
          <Text numberOfLines={1} style={styles.videoTitle}>{selectedVideo?.title}</Text>
          <Text numberOfLines={1} style={styles.videoChannel}>{selectedVideo?.channel}</Text>
        </View>
        <IconButton name="close" size={22} color={C.muted} onPress={() => setSelectedVideo(null)} />
      </View>
      {selectedVideo ? <WebView
        key={selectedVideo.id}
        source={{
          uri: `https://www.youtube.com/embed/${selectedVideo.id}?autoplay=1&playsinline=1&controls=1&rel=0&origin=https%3A%2F%2Fcom.echoplay.mobile`,
          headers: { Referer: 'https://com.echoplay.mobile' }
        }}
        style={styles.videoWebView}
        javaScriptEnabled
        domStorageEnabled
        allowsFullscreenVideo
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        setSupportMultipleWindows={false}
        originWhitelist={['https://*']}
        onError={() => Alert.alert('Video unavailable', 'This video could not be embedded. Check your connection or whether the uploader allows embedding.')}
      /> : null}
      <View style={styles.videoNotice}>
        <Ionicons name="information-circle-outline" size={16} color={C.muted} />
        <Text style={styles.videoNoticeText}>YouTube playback stays inside EchoPlay. YouTube videos may pause when the app is backgrounded; background playback is supported for local audio.</Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.root}>
      <LinearGradient pointerEvents="none" colors={['#28143F', '#111126', '#080D22', '#170E2B']} locations={[0, 0.34, 0.72, 1]} style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={styles.ambientViolet} />
      <View pointerEvents="none" style={styles.ambientBlue} />
      <View pointerEvents="none" style={styles.ambientPink} />
      <StatusBar barStyle="light-content" backgroundColor={C.bg} />
      {selectedVideo ? renderVideo() : full && track ? renderPlayer() : <>
        <View style={styles.topBar}>
          <Pressable onPress={() => changeTab('Home')} style={styles.brand}>
            <View style={styles.brandMark}><Ionicons name="musical-note" color="#160D27" size={18} /></View>
            <Text style={styles.brandName}>echo<Text style={styles.brandAccent}>play</Text></Text>
          </Pressable>
          <Pressable style={styles.topAction} onPress={() => changeTab('Search')}><Ionicons name="search" color={C.text} size={19} /></Pressable>
        </View>
        <Animated.View style={{ flex: 1, opacity: tabAnim, transform: [{ scale: tabAnim }] }}>
          {tab === 'Home' ? renderHome() : tab === 'Search' ? renderSearch() : tab === 'Library' ? renderLibrary() : renderHistory()}
        </Animated.View>
        {track ? <GlassSurface style={styles.miniPlayer} intensity={62}><Pressable style={styles.glassCardPressable} onPress={() => setFull(true)}>
          <View style={styles.miniArtwork}><Ionicons name="musical-notes" color={C.purple} size={19} /></View>
          <View style={styles.trackMeta}><Text numberOfLines={1} style={styles.miniTitle}>{track.title}</Text><Text style={styles.miniSubtitle}>Now playing · Local audio</Text></View>
          <IconButton name={status.playing ? 'pause' : 'play'} size={22} onPress={togglePlayback} />
          <IconButton name="chevron-up" color={C.muted} onPress={() => setFull(true)} />
        </Pressable></GlassSurface> : null}
        <GlassSurface style={styles.navDock} intensity={52}>
          <View style={styles.navDockContent} onLayout={event => setNavWidth(event.nativeEvent.layout.width)}>
            <Animated.View pointerEvents="none" style={[styles.navIndicator, {
              width: Math.max(0, (navWidth - 12) / 4),
              transform: [{ translateX: navAnim.interpolate({ inputRange: [0, 1, 2, 3], outputRange: [0, Math.max(0, (navWidth - 12) / 4), Math.max(0, (navWidth - 12) / 2), Math.max(0, ((navWidth - 12) / 4) * 3)] }) }]
            }]} />
            {navItems.map(item => {
              const selected = tab === item.name;
              return <Pressable key={item.name} onPress={() => changeTab(item.name)} style={styles.navItem}>
                <Ionicons name={item.icon} size={20} color={selected ? C.text : C.muted} />
                <Text style={[styles.navLabel, !selected && styles.navLabelInactive]}>{item.name}</Text>
              </Pressable>;
            })}
          </View>
        </GlassSurface>
      </>}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#090817', paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 0) : 0, paddingBottom: Platform.OS === 'android' ? 24 : 0 },
  ambientViolet: { position: 'absolute', width: 310, height: 310, borderRadius: 155, backgroundColor: 'rgba(153,70,220,0.22)', top: 55, left: -155 },
  ambientBlue: { position: 'absolute', width: 300, height: 380, borderRadius: 190, backgroundColor: 'rgba(38,88,210,0.18)', right: -175, top: 300 },
  ambientPink: { position: 'absolute', width: 230, height: 230, borderRadius: 115, backgroundColor: 'rgba(224,73,190,0.13)', right: -105, top: 70 },
  glassSurface: { overflow: 'hidden', backgroundColor: 'rgba(31,26,45,0.94)', borderWidth: 1, borderColor: 'rgba(225,211,255,0.16)' },
  glassTopHighlight: { position: 'absolute', top: 0, left: 18, right: 18, height: 1, backgroundColor: 'rgba(255,255,255,0.16)' },
  glassCardPressable: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9 },
  quickCardContent: { flex: 1, justifyContent: 'center' },
  navDockContent: { flexDirection: 'row', alignItems: 'center', padding: 6, minHeight: 68, position: 'relative' },
  topBar: { height: 62, paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  brandMark: { width: 31, height: 31, borderRadius: 11, backgroundColor: C.purple, alignItems: 'center', justifyContent: 'center' },
  brandName: { color: C.text, fontSize: 21, fontWeight: '800', letterSpacing: -0.8 },
  brandAccent: { color: C.purple },
  topAction: { width: 39, height: 39, borderRadius: 14, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line },
  scrollContent: { paddingHorizontal: 21, paddingTop: 14, paddingBottom: 38, gap: 17 },
  welcomeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  eyebrow: { color: C.purple, fontSize: 10, fontWeight: '800', letterSpacing: 1.8 },
  pageTitle: { color: C.text, fontSize: 29, fontWeight: '800', letterSpacing: -1.1, marginTop: 5 },
  pageSubtitle: { color: C.muted, fontSize: 13, marginTop: 5, lineHeight: 19 },
  avatar: { width: 43, height: 43, borderRadius: 16, backgroundColor: C.surface2, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  heroCard: { minHeight: 236, borderRadius: 27, padding: 22, backgroundColor: 'rgba(67,47,96,0.88)', overflow: 'hidden', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(229,208,255,0.30)' },
  heroGlow: { position: 'absolute', width: 210, height: 210, borderRadius: 105, backgroundColor: '#8B5CF6', opacity: 0.25, right: -45, top: -60 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.green },
  heroTag: { color: '#D9C9FF', fontSize: 9, fontWeight: '800', letterSpacing: 1.5 },
  heroTitle: { color: '#FFF', fontSize: 31, lineHeight: 35, fontWeight: '800', letterSpacing: -1.1, maxWidth: '72%' },
  heroCopy: { color: '#D3C4EC', fontSize: 12, marginTop: 9, marginBottom: 17 },
  primaryButton: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#D7C4FF', paddingHorizontal: 16, paddingVertical: 11, borderRadius: 15, alignSelf: 'flex-start' },
  primaryButtonText: { color: '#160D27', fontSize: 12, fontWeight: '800' },
  heroDisc: { position: 'absolute', right: -22, bottom: -23, width: 165, height: 165, borderRadius: 83, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(13,8,27,0.28)' },
  discInner: { width: 112, height: 112, borderRadius: 56, borderWidth: 17, borderColor: 'rgba(214,195,255,0.25)', backgroundColor: '#65439A', alignItems: 'center', justifyContent: 'center' },
  quickActions: { flexDirection: 'row', gap: 11 },
  quickCard: { flex: 1, minHeight: 116, backgroundColor: 'rgba(42,35,57,0.94)', borderRadius: 20, padding: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' },
  quickIcon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  quickTitle: { color: C.text, fontSize: 13, fontWeight: '700' },
  quickCopy: { color: C.muted, fontSize: 11, marginTop: 4 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 5, marginBottom: -5 },
  sectionTitle: { color: C.text, fontSize: 17, fontWeight: '700', letterSpacing: -0.3 },
  sectionAction: { color: C.purple, fontSize: 12, fontWeight: '700' },
  trackRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(39,32,53,0.94)', borderRadius: 17, padding: 11, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  trackRowCompact: { backgroundColor: 'transparent', borderWidth: 0, borderBottomWidth: 1, borderBottomColor: C.line, borderRadius: 0, paddingHorizontal: 2 },
  trackArtwork: { width: 45, height: 45, borderRadius: 13, backgroundColor: '#29203E', alignItems: 'center', justifyContent: 'center' },
  trackMeta: { flex: 1, minWidth: 0 },
  trackTitle: { color: C.text, fontSize: 13, fontWeight: '600' },
  trackSubtitle: { color: C.muted, fontSize: 10, marginTop: 4 },
  iconButton: { padding: 7, alignItems: 'center', justifyContent: 'center' },
  infoNote: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', padding: 12, borderRadius: 14, backgroundColor: C.surface },
  infoText: { color: C.muted, fontSize: 10, lineHeight: 15, flex: 1 },
  emptyState: { alignItems: 'center', paddingHorizontal: 24, paddingVertical: 27, backgroundColor: C.surface, borderRadius: 21, borderWidth: 1, borderColor: C.line },
  emptyIcon: { width: 58, height: 58, borderRadius: 20, backgroundColor: 'rgba(167,139,250,0.12)', alignItems: 'center', justifyContent: 'center', marginBottom: 13 },
  emptyTitle: { color: C.text, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  emptySubtitle: { color: C.muted, fontSize: 11, lineHeight: 17, textAlign: 'center', marginTop: 6, maxWidth: 250 },
  outlineButton: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 13, borderWidth: 1, borderColor: 'rgba(167,139,250,0.45)', paddingHorizontal: 13, paddingVertical: 9, marginTop: 16 },
  outlineButtonText: { color: C.text, fontSize: 11, fontWeight: '700' },
  searchBox: { minHeight: 57, borderRadius: 18, backgroundColor: 'rgba(38,31,55,0.94)', borderWidth: 1, borderColor: 'rgba(211,183,255,0.30)', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 13, gap: 9 },
  searchInput: { flex: 1, color: C.text, fontSize: 13, paddingVertical: 13 },
  searchSubmit: { width: 35, height: 35, borderRadius: 12, backgroundColor: C.purple, alignItems: 'center', justifyContent: 'center' },
  searchPrompt: { alignItems: 'center', paddingTop: 54, paddingHorizontal: 20 },
  searchArt: { width: 94, height: 94, borderRadius: 32, backgroundColor: '#251B3A', alignItems: 'center', justifyContent: 'center', marginBottom: 20, borderWidth: 1, borderColor: 'rgba(167,139,250,0.25)' },
  resultHint: { color: C.muted, fontSize: 11, marginTop: -7 },
  youtubeRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line },
  youtubeThumb: { width: 105, height: 62, borderRadius: 11, backgroundColor: C.surface2 },
  loading: { alignItems: 'center', gap: 10, padding: 35 },
  loadingText: { color: C.muted, fontSize: 12 },
  librarySummary: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(58,43,82,0.92)', borderRadius: 21, padding: 18, borderWidth: 1, borderColor: 'rgba(222,196,255,0.25)' },
  summaryNumber: { color: C.text, fontSize: 26, fontWeight: '800' },
  summaryLabel: { color: '#C5B5E6', fontSize: 9, letterSpacing: 1.2, marginTop: 3, fontWeight: '700' },
  summaryDivider: { height: 39, width: 1, backgroundColor: 'rgba(255,255,255,0.14)', marginHorizontal: 22 },
  summaryDisc: { marginLeft: 'auto', width: 51, height: 51, borderRadius: 18, backgroundColor: 'rgba(167,139,250,0.14)', alignItems: 'center', justifyContent: 'center' },
  importBanner: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(42,35,57,0.94)', padding: 14, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' },
  importIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#65439A', alignItems: 'center', justifyContent: 'center' },
  historyHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  miniPlayer: { flexDirection: 'row', alignItems: 'center', gap: 9, marginHorizontal: 13, marginBottom: 10, padding: 9, backgroundColor: 'rgba(39,32,55,0.96)', borderRadius: 17, borderWidth: 1, borderColor: 'rgba(226,205,255,0.30)' },
  miniArtwork: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#3B2C5D', alignItems: 'center', justifyContent: 'center' },
  miniTitle: { color: C.text, fontSize: 11, fontWeight: '700' },
  miniSubtitle: { color: C.purple, fontSize: 9, marginTop: 3 },
  navDock: { alignSelf: 'stretch', borderRadius: 27, marginHorizontal: 16, marginTop: 2, marginBottom: 5, backgroundColor: 'rgba(29,24,42,0.97)', borderColor: 'rgba(223,211,255,0.18)', shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 15, shadowOffset: { width: 0, height: 5 }, elevation: 12 },
  navIndicator: { position: 'absolute', left: 6, top: 6, bottom: 6, borderRadius: 21, backgroundColor: 'rgba(142,103,220,0.48)', borderWidth: 1, borderColor: 'rgba(230,216,255,0.22)' },
  navItem: { flex: 1, minWidth: 0, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 8, borderRadius: 21, zIndex: 1 },
  navLabel: { color: C.text, fontSize: 10, fontWeight: '800' },
  navLabelInactive: { color: C.muted, fontWeight: '600' },
  playerScreen: { flex: 1, paddingHorizontal: 25, paddingTop: 14, paddingBottom: 20, justifyContent: 'space-between' },
  playerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  playerHeaderTitle: { color: C.text, fontSize: 12, fontWeight: '700', marginTop: 4 },
  albumWrap: { alignSelf: 'center', width: 270, height: 270, alignItems: 'center', justifyContent: 'center', marginVertical: 10 },
  albumGlow: { position: 'absolute', width: 250, height: 250, borderRadius: 125, backgroundColor: '#7545B8' },
  albumArt: { width: 224, height: 224, borderRadius: 36, backgroundColor: '#38265C', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-5deg' }], borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  albumRing: { width: 152, height: 152, borderRadius: 76, borderWidth: 2, borderColor: 'rgba(235,220,255,0.45)', alignItems: 'center', justifyContent: 'center' },
  albumCenter: { width: 112, height: 112, borderRadius: 56, backgroundColor: '#7653A8', alignItems: 'center', justifyContent: 'center' },
  albumSparkle: { position: 'absolute', top: 25, right: 25 },
  playerTrackInfo: { flexDirection: 'row', alignItems: 'center', gap: 15, marginTop: 2 },
  playerTrackTitle: { color: C.text, fontSize: 19, fontWeight: '800', letterSpacing: -0.4 },
  playerTrackArtist: { color: C.purple, fontSize: 9, letterSpacing: 1.4, fontWeight: '800', marginTop: 7 },
  progressArea: { marginTop: 9 },
  progressTrack: { height: 5, borderRadius: 3, backgroundColor: '#343144', overflow: 'hidden' },
  progressFill: { height: 5, borderRadius: 3, backgroundColor: C.purple },
  timeLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  timeText: { color: C.muted, fontSize: 10, fontVariant: ['tabular-nums'] },
  mainControls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 3 },
  playButton: { width: 67, height: 67, borderRadius: 24, backgroundColor: C.purple, alignItems: 'center', justifyContent: 'center', shadowColor: C.purple, shadowOpacity: 0.3, shadowRadius: 14, elevation: 8 },
  playerTools: { flexDirection: 'row', justifyContent: 'center', gap: 12 },
  toolChip: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: C.surface2, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 10, borderWidth: 1, borderColor: C.line },
  toolText: { color: C.text, fontSize: 10, fontWeight: '600' },
  backgroundHint: { color: C.muted, fontSize: 10, textAlign: 'center' },
  videoScreen: { flex: 1, paddingHorizontal: 14, paddingTop: 8, paddingBottom: 10, gap: 12 },
  videoHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  videoHeading: { flex: 1, minWidth: 0 },
  videoTitle: { color: C.text, fontSize: 13, fontWeight: '700' },
  videoChannel: { color: C.muted, fontSize: 10, marginTop: 3 },
  videoWebView: { flex: 1, backgroundColor: '#000', borderRadius: 16, overflow: 'hidden' },
  videoNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, paddingHorizontal: 4, paddingVertical: 5 },
  videoNoticeText: { flex: 1, color: C.muted, fontSize: 10, lineHeight: 15 }
});
