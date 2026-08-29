// Real camera/webcam sources for the Live Monitoring page.
//
// There is no public, free, real-time RTSP/HLS feed for Assam river gauges
// or embankment CCTV today — state disaster-management camera networks are
// not exposed to the public internet. So this file ships EMPTY by default,
// and the UI honestly shows "Not connected" instead of faking a live feed.
//
// If you have access to real camera streams (a district's own CCTV, a
// public webcam service, YouTube live embeds, etc.), add entries here:
//
// export const CAMERA_SOURCES = [
//   {
//     id: 'cam1',
//     name: 'Saraighat Bridge Gauge Feed',
//     location: 'Guwahati, Brahmaputra',
//     type: 'hls',          // 'hls' | 'youtube' | 'mjpeg'
//     url: 'https://example.com/stream.m3u8',
//   },
// ]
//
// - type 'hls'      → played with an <video> + hls.js source
// - type 'youtube'  → embedded via <iframe> (works great for public YouTube live cams)
// - type 'mjpeg'    → rendered directly as an <img src>
export const CAMERA_SOURCES = []
