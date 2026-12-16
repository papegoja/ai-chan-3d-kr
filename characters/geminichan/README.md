# 제미나이쨩 · Gemini-chan

[전체 캐릭터 목록](../../README.md) · [디자인 시트](https://github.com/nonunsaram/ai-chan-sheets-kr/tree/414d2538895559a8115a303a0ce03f4176ad9480/characters/geminichan/original) · [GLB](../../Gemini-chan.glb) · [Blender](../../Gemini-chan.blend)

제미나이쨩의 **얼굴**을 확대해 눈동자의 금빛 별과 그 아래로 퍼지는 푸른 빛을 살펴보세요. 시선을 바꾸면 별은 눈동자를 따라가고, 시점을 돌리면 각막에 비친 빛이 움직입니다. **전신**으로 돌아와 달리기를 선택하면 머리카락 끝과 치마 주름이 발걸음을 따라 움직입니다.

![제미나이쨩의 얼굴과 대기 자세, 노을 속에서 달리는 옆모습](../../docs/Gemini-chan.jpg)

[뷰어 열기](#뷰어-열기) · [데스크톱과 모바일 화면](#뷰어-화면) · [대기 동작 영상](#대기-동작)

## 뷰어 열기

**`Gemini-chan.html`이 있다면** 파일을 두 번 클릭해 WebGL 2를 지원하는 브라우저에서 여세요. 모델과 텍스처가 모두 들어 있어 한 파일로 오프라인에서 실행할 수 있습니다.

**저장소를 처음 복제했다면** Node.js 22 이상과 npm을 설치하고 저장소 최상위 폴더에서 실행하세요.

```sh
npm ci
npm run build -- geminichan
```

`Gemini-chan.html`이 최상위 폴더에 만들어집니다. 뷰어는 [배포용 GLB](../../Gemini-chan.glb) 하나를 사용합니다. 생성한 HTML은 Git에서 제외합니다.

## 조작 방법

- **시점** · 마우스 왼쪽 버튼으로 드래그하면 회전하고, 오른쪽 버튼으로 드래그하면 화면이 이동합니다. 마우스 휠이나 터치 화면의 두 손가락으로 확대하거나 축소하세요.
- **표정** · 얼굴을 확대하고 자동 표정을 끄면 미소, 눈 감기, 시선을 직접 조절할 수 있습니다.
- **동작** · 대기, 산책, 걷기, 달리기, 전력 질주를 선택하거나 연속 동작으로 전환해 보세요. 스페이스바로 재생하거나 멈추고 재생 위치를 바꿔 원하는 자세를 볼 수 있습니다.
- **부위 확대** · 블라우스, 리본, 치마, 양쪽 구두를 선택하면 카메라가 해당 부위를 따라갑니다. 옆에서 달리기를 보면 소매가 어깨와 팔꿈치에서 접히고 앞쪽 치마 주름이 들리는 모습을 확인하기 좋습니다.

## 뷰어 화면

| 낮 · 얼굴과 표정 | 밤 · 눈동자 확대 |
| :---: | :---: |
| [![낮 조명에서 미소 짓는 제미나이쨩의 얼굴과 양 갈래 머리](../../docs/gemini-chan/viewer-face.jpg)](../../docs/gemini-chan/viewer-face.jpg) | [![밤 조명에서 정면으로 본 푸른 눈동자와 금빛 별](../../docs/gemini-chan/viewer-eyes.jpg)](../../docs/gemini-chan/viewer-eyes.jpg) |
| **블라우스 · 리본과 멜빵** | **노을 · 전력 질주** |
| [![흰 블라우스 위의 청록색 리본과 멜빵에 달린 별 장식](../../docs/gemini-chan/viewer-ribbon.jpg)](../../docs/gemini-chan/viewer-ribbon.jpg) | [![노을을 배경으로 전력 질주하는 제미나이쨩의 옆모습](../../docs/gemini-chan/viewer-sprint.jpg)](../../docs/gemini-chan/viewer-sprint.jpg) |

<details>
<summary>제미나이쨩 모바일 뷰어 화면 보기</summary>

| 얼굴 확대 | 달리기 | 대기 |
| :---: | :---: | :---: |
| [![모바일에서 본 제미나이쨩의 얼굴과 하단 표정 조절 패널](../../docs/gemini-chan/mobile-face.jpg)](../../docs/gemini-chan/mobile-face.jpg) | [![노을 아래에서 달리는 제미나이쨩의 옆모습과 재생 위치 조절 막대](../../docs/gemini-chan/mobile-run.jpg)](../../docs/gemini-chan/mobile-run.jpg) | [![밤 조명에서 대기 중인 제미나이쨩과 모바일 동작 선택 화면](../../docs/gemini-chan/mobile-idle.jpg)](../../docs/gemini-chan/mobile-idle.jpg) |

</details>

## 대기 동작

왼쪽에서 시선과 미소가 바뀔 때 오른쪽에서는 같은 순간 양 갈래 머리와 소매가 어떻게 움직이는지 살펴보세요. 전체 영상에서는 카메라가 천천히 반대편으로 돌아갑니다.

[![제미나이쨩의 대기 동작을 낮과 노을 조명으로 나란히 담은 3초 반복 미리보기](../../docs/gemini-chan/idle.webp)](../../docs/gemini-chan/idle.mp4)

[제미나이쨩 대기 동작 영상 내려받기](https://raw.githubusercontent.com/papegoja/ai-chan-3d-kr/main/docs/gemini-chan/idle.mp4) · MP4 · 12초 · 1920 × 1080 · 60 fps

## 블라우스와 멜빵

**부위 확대**에서 **블라우스**를 선택하고 옆으로 돌린 뒤 전력 질주를 재생해 보세요. 소매와 몸판이 만나는 선은 팔을 앞뒤로 흔들 때 함께 움직입니다. 팔꿈치 안쪽에서는 천이 접히고 바깥쪽에서는 둥글게 펴집니다. 소매 끝에는 커프스 위로 짧은 주름이 모입니다.

![흰 블라우스의 어깨와 손목 주름, 달릴 때 팔꿈치 안쪽에 모이는 주름](../../docs/gemini-chan/fabric.jpg)

앞쪽 멜빵은 어깨에서 허리까지 완만하게 좁아지고, 블라우스 자락이 접히는 곳에서 황동 고리로 이어집니다. 길이 조절 장식은 등에서 교차하는 끈에 달았습니다.

**리본**을 확대하면 면 블라우스의 고운 짜임과 멜빵의 가로 골이 보입니다. 시점을 돌리면 청록색 리본을 따라 흐르는 윤기와 에나멜 별 장식에 맺히는 작은 빛을 비교할 수 있습니다. 치마에는 접힌 선을 따라 사선 무늬가 이어지도록 했습니다.

![제미나이쨩 블라우스의 앞면과 옆면, 등에서 교차하는 멜빵](../../docs/Gemini-chan-blouse.jpg)

## 모델과 동작 편집

지피쨩의 뼈대와 얼굴 메시, 관절 보정 키를 바탕으로 머리와 몸의 비율을 바꾸고 볼과 턱, 눈꺼풀, 미소를 다시 다듬었습니다. 양 갈래 머리와 리본, 블라우스, 멜빵, 주름치마, 로퍼는 제미나이쨩의 시트에 맞춰 만들었습니다.

[눈매](model/fit.mjs)와 [미소](model/smile.mjs)는 서로 독립적으로 조절합니다. `Smile` 값을 올리면 입꼬리가 벌어지고 윗니가 드러납니다. 입술의 각 표정 키는 볼의 곡면에 맞춰 배치했습니다.

[Blender 파일](../../Gemini-chan.blend)을 열면 걷기 동작이 선택되어 있습니다. 액션 편집기에서 동작을 바꾸고 `Gemini-chan • Rig`의 사용자 정의 속성에서 `Smile`, `Blink` 등을 조절하세요. 텍스트 편집기의 **Gemini-chan • 사용 안내**에 각 동작의 프레임 범위와 카메라 사용법이 있습니다.

면, 능직, 실크, 그로그랭의 [직물 텍스처](model/weave.mjs)는 GLB에 포함되어 있습니다. Blender의 셰이더 편집기에서 `Thread relief` 노드의 강도를 바꾸면 실의 요철을 조절할 수 있습니다.

멜빵 아래에는 얕은 그늘을, 허리띠 위에는 비스듬히 당겨지는 주름을 넣었습니다. 팔을 굽히면 소매 안쪽의 그늘이 짙어지고 바깥쪽은 밝아집니다.

대기 동작에서는 두 발을 바닥에 붙인 채 무게중심을 옮깁니다. 치맛단은 골반을 따라 살짝 늦게 흔들립니다.

두 팔이 굽혀지는 각도에 따라 팔꿈치 안팎의 주름이 따로 접히고 펴집니다. 다섯 동작의 GLB 트랙과 Blender 액션에 `SleeveFoldLeft`와 `SleeveFoldRight` 값을 기록했습니다. Blender에서 직접 포즈를 잡을 때는 리그의 두 속성을 0에서 1 사이로 조절할 수 있습니다.

소매의 입체 주름과 그 안쪽에 드리운 그림자는 같은 [재단 패턴](model/folds.mjs)을 따라 만듭니다. 치마에는 허리에서 사선으로 당겨진 주름을 넣었습니다. Blender에서 블라우스 몸판과 소매, 치마 재질의 `Fold shadows` 노드에 있는 `Factor`를 바꾸면 주름의 그림자 농도가 달라집니다.

치마에는 전용 뼈 28개가 있습니다. 다섯 동작에 주름의 회전을 기록해 GLB와 Blender에서도 재생할 수 있습니다. 뷰어에서는 방향을 바꾸거나 여러 동작을 이어 붙일 때 허벅지 각도에 맞춰 주름을 다시 계산합니다. 눈동자의 별빛과 머리카락의 윤기는 뷰어 전용 셰이더로 표현해 다른 렌더러와 차이가 있습니다.

## 소스에서 다시 만들기

`npm ci`를 마쳤다면 최상위 폴더에서 아래 명령을 실행하세요. 모델 생성에는 저장소의 [GP-chan.glb](../../GP-chan.glb)가 필요합니다. 작업 결과는 모두 `build/`에 저장됩니다.

```sh
npm run model -- geminichan
npm run build -- geminichan --from-build
npm run test:viewer -- geminichan --from-build
npm run blend -- geminichan
```

뷰어 검사에는 Playwright용 Chromium이 필요합니다. 설치되어 있지 않다면 `npx playwright install chromium`을 실행하세요. Blender 내보내기는 Blender 5.2.1에서 확인했습니다. `blender` 명령이 없다면 환경 변수 `BLENDER`에 실행 파일 경로를 지정하세요. 내보내기는 `build/Gemini-chan.glb`를 우선 사용하며, 없으면 최상위 폴더의 배포용 파일을 읽습니다.

`npm test`는 저장소에 담긴 배포용 모델을, `npm run test:viewer -- geminichan`은 최상위 폴더의 뷰어를 검사합니다.
