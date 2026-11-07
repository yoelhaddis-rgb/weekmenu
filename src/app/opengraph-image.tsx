import { ImageResponse } from "next/og";

export const alt = "Weekmenu: een weekmenu dat past bij je Albert Heijn-mandje";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: 80,
          background: "#fbf5ea",
          color: "#2e2a1e",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ fontSize: 34, color: "#b94a29", fontWeight: 700 }}>Weekmenu · pilot</div>
        <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.1, marginTop: 24 }}>
          Een weekmenu dat past bij je Albert Heijn-mandje
        </div>
        <div style={{ fontSize: 36, marginTop: 36, opacity: 0.9 }}>
          voor 1 tot 6 personen · je kiest zelf · één link vult je mandje
        </div>
      </div>
    ),
    size,
  );
}
