import { LinearGradient } from "expo-linear-gradient";
import { ReactNode, useCallback, useMemo, useState } from "react";
import { Image, TouchableOpacity, useWindowDimensions, View } from "react-native";
import { WebView, WebViewMessageEvent } from "react-native-webview";

import ExpandChevron from "@/common/components/ExpandChevron/ExpandChevron";
import Typography from "@/common/components/Typography/Typography";
import {
  DESCRIPTION_IMAGE_CSS,
  DESCRIPTION_PADDING,
  markPhotoParagraphs,
} from "@/features/product/utils/descriptionImages";

/**
 * 접힌 상세 정보의 높이 (시안 C7 `detailMax`).
 *
 * 화면 폭(≈390)에 맞추면 첫 이미지 한 장에서 잘려 "상세가 이게 전부인가" 싶게 끝난다.
 * 620은 이미지 한 장 + 본문 도입부까지 보이는 높이라, 더 볼지 말지를 판단할 근거가 남는다.
 */
const COLLAPSED_HEIGHT = 620;

/** 페이드는 **아래 90px에만** 건다 — 전체에 깔면 접힌 내용이 통째로 흐려져 읽히지 않는다 */
const FADE_HEIGHT = 90;

/** 상세 이미지 세로 비율(1080×2000) — 받기 전에 높이를 잡아야 접힘 계산이 흔들리지 않는다 */
const DETAIL_IMAGE_RATIO = 2000 / 1080;

interface ProductDetailInfoProps {
  description: string; // html 형태
  isExpand: boolean;
  onPressExpand: () => void;
  /**
   * 접힌 본문과 [상세 정보 더 보기] **사이**에 들어가는 자리 — 지금은 고시 요약 표다(시안 C7).
   *
   * 표를 버튼 아래로 내리면 본문을 펼칠 때마다 표가 화면 밖으로 밀려난다. 요약은 본문을
   * 펼치든 아니든 항상 같은 자리에 있어야 하는 값이라 버튼보다 위에 둔다.
   */
  beforeExpandButton?: ReactNode;
  /**
   * 본문 위에 깔리는 상세 이미지 — **WebView가 아니라 네이티브로** 그린다.
   *
   * 번들에 담긴 파일을 WebView에서 열려면 iOS에서 경로 권한 문제가 생긴다.
   * 서버가 주는 상세는 지금처럼 HTML 본문에 이미지가 섞여 오므로, 이 프롭은 비워 둔다.
   */
  detailImageUrls?: Array<string>;
}

export default function ProductDetailInfo(props: ProductDetailInfoProps) {
  const { description, isExpand, onPressExpand, beforeExpandButton, detailImageUrls } = props;
  const [height, setHeight] = useState(0);
  const { width } = useWindowDimensions();

  const imageHeight = width * DETAIL_IMAGE_RATIO;
  const imagesTotalHeight = (detailImageUrls?.length ?? 0) * imageHeight;
  const contentHeight = imagesTotalHeight + height;

  const htmlContent = useMemo(
    () =>
      `
    <!DOCTYPE html>
    <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.css">
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          /* 글꼴을 안 주면 iOS WKWebView는 영문 · 숫자를 Times(명조)로 그린다 — 앱과 같은 Pretendard, 없으면 시스템 고딕 */
          body { margin: 0; padding: ${DESCRIPTION_PADDING}px; overflow: hidden; font-family: Pretendard, -apple-system, "Apple SD Gothic Neo", sans-serif; -webkit-text-size-adjust: 100%; }
          /*
            판매자 HTML은 글자 크기 · 줄 간격을 안 주는 경우가 많다 — 그대로 두면 브라우저 기본값(16px · 줄 간격 1.2)이라
            앱 글씨보다 크고 빽빽하다. 디자인 시스템 본문(13.5 / 1.6 · #3C3C3C)을 기본으로 깔고, 판매자가 직접 준 스타일은 그대로 둔다.
            위의 여백 초기화로 제목 · 문단이 붙으므로 블록 사이에만 숨 쉴 틈을 준다. 한글은 단어 중간에서 끊지 않는다
          */
          body { font-size: 13.5px; line-height: 1.6; color: #3C3C3C; word-break: keep-all; overflow-wrap: anywhere; }
          h1, h2, h3, h4, h5, h6, strong, b { color: #0F0F0F; }
          h1, h2, h3, h4, h5, h6 { line-height: 1.4; }
          h1, h2, h3, h4, h5, h6, p, ul, ol, blockquote, table { margin-bottom: 8px; }
          ul, ol { padding-left: 18px; }
          ${DESCRIPTION_IMAGE_CSS}
        </style>
      </head>
      <body>
        ${markPhotoParagraphs(description)}
      </body>
    </html>
  `,
    [description]
  );

  const injectedJS = `
    setTimeout(() => {
      const height = document.body.scrollHeight;
      window.ReactNativeWebView.postMessage(height);
    }, 100);
    true;
  `;

  const handleMessage = useCallback((e: WebViewMessageEvent) => {
    const height = Number(e.nativeEvent.data);

    setHeight(height);
  }, []);

  const shouldDisplayExpandButton = useMemo(() => contentHeight > COLLAPSED_HEIGHT, [contentHeight]);

  return (
    <View>
      <View style={{ height: isExpand ? contentHeight : COLLAPSED_HEIGHT, overflow: "hidden" }}>
        {detailImageUrls?.map(url => (
          <Image key={url} source={{ uri: url }} style={{ width, height: imageHeight }} resizeMode="cover" />
        ))}
        <WebView
          source={{ html: htmlContent }}
          injectedJavaScript={injectedJS}
          onMessage={handleMessage}
          style={{ height: height || COLLAPSED_HEIGHT }}
          scrollEnabled={false}
          pointerEvents="none"
          originWhitelist={["*"]}
        />
        {shouldDisplayExpandButton && !isExpand && (
          <LinearGradient
            pointerEvents="none"
            colors={["rgba(255,255,255,0)", "#FFFFFF"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              height: FADE_HEIGHT,
            }}
          />
        )}
      </View>
      {beforeExpandButton}

      {shouldDisplayExpandButton ? (
        <View className="px-14 pb-20 pt-16">
          <TouchableOpacity
            onPress={onPressExpand}
            activeOpacity={0.75}
            className="h-44 flex-row items-center justify-center rounded-base border border-gray3"
            style={{ gap: 6 }}
          >
            <Typography style={{ fontSize: 13, fontWeight: "600", lineHeight: 13 }} className="text-ink76">
              {isExpand ? "상세 정보 접기" : "상세 정보 더 보기"}
            </Typography>
            <ExpandChevron expanded={isExpand} size={12} color="#3C3C3C" />
          </TouchableOpacity>
        </View>
      ) : (
        /* 버튼이 없으면 그 자리의 아래 여백도 사라져 다음 밴드가 표에 붙는다 */
        <View className="h-20" />
      )}
    </View>
  );
}
