# 클로드쨩 · Claude-chan

[전체 캐릭터 목록](../../README.md) · [디자인 시트](https://github.com/nonunsaram/ai-chan-sheets-kr/tree/414d2538895559a8115a303a0ce03f4176ad9480/characters/claudechan/original) · [GLB](../../Claude-chan.glb) · [Blender](../../Claude-chan.blend) · [대기 동작 영상](#대기-동작)

**얼굴**을 선택하고 시점을 천천히 돌려 보세요. 앞머리 사이로 보이는 금빛 실핀과 볼을 감싸는 잔머리, 귀 뒤로 비치는 살구색 속머리를 볼 수 있습니다. **후면**에서는 양옆에서 땋아 내린 머리카락이 뒤에서 한 갈래로 모입니다.

![클로드쨩의 앞머리와 귀 옆의 꽃 장식, 뒷머리의 땋은 부분과 금빛 머리끈](../../docs/claude-chan/hair.jpg)

## 뷰어 열기

**`Claude-chan.html`이 있다면** 파일을 두 번 클릭해 WebGL 2를 지원하는 브라우저에서 여세요. 모델과 텍스처가 모두 들어 있어 오프라인에서도 실행할 수 있습니다.

**저장소를 처음 복제했다면** Node.js 22 이상과 npm을 설치하고 저장소 최상위 폴더에서 실행하세요.

```sh
npm ci
npm run build -- claudechan
```

[배포용 GLB](../../Claude-chan.glb)를 담은 `Claude-chan.html`이 최상위 폴더에 만들어집니다. 생성한 HTML은 Git에서 제외합니다.

## 조작 방법

- **시점** · 마우스 왼쪽 버튼으로 드래그하면 회전하고, 오른쪽 버튼으로 드래그하면 화면이 이동합니다. 마우스 휠이나 터치 화면의 두 손가락으로 확대하거나 축소하세요.
- **표정** · 자동 표정을 끄면 미소와 시선을 직접 조절할 수 있습니다. 조명과 시점을 바꾸면 보랏빛과 호박색이 겹친 눈동자 위로 반사광이 움직입니다.
- **동작** · 대기, 산책, 걷기, 달리기, 전력 질주 중 하나를 고르거나 연속 동작을 재생하세요. 스페이스바로 재생을 멈춘 뒤 재생 위치를 옮기면 머리카락과 치마 주름이 움직이는 시점을 비교할 수 있습니다.
- **부위 확대** · 조끼, 크라바트, 치마, 양쪽 구두를 가까이 볼 수 있습니다. 옆에서 달리기를 재생하면 소매가 팔꿈치 안쪽에서 접히고 치마 안쪽의 자주색 주름이 펼쳐집니다.

## 안경과 노트

처음에는 두 소품이 모두 꺼져 있습니다. **안경**을 켜면 짙은 갈색 테의 안경을 씁니다. **노트**를 켜면 왼손 손가락이 표지를 감싸고, 끄면 손가락이 원래 동작을 따라 움직입니다. 두 소품은 따로 켜거나 함께 사용할 수 있습니다.

![둥근 모서리의 안경과 왼손에 든 깃펜 문양 노트](../../docs/claude-chan/accessories.jpg)

## 뷰어 화면

| 낮 · 앞머리와 눈동자 | 뒷모습 · 반묶음과 땋은 머리 |
| :---: | :---: |
| [![옆으로 흐르는 앞머리와 보랏빛에서 호박색으로 이어지는 눈동자](../../docs/claude-chan/viewer-face.jpg)](../../docs/claude-chan/viewer-face.jpg) | [![양옆에서 모여 하나로 이어지는 땋은 머리와 금빛 머리끈](../../docs/claude-chan/viewer-braid.jpg)](../../docs/claude-chan/viewer-braid.jpg) |
| **소품 · 안경** | **노을 · 전력 질주** |
| [![짙은 갈색 안경을 쓴 클로드쨩](../../docs/claude-chan/viewer-glasses.jpg)](../../docs/claude-chan/viewer-glasses.jpg) | [![노을 아래에서 긴 머리를 흩날리며 달리는 모습](../../docs/claude-chan/viewer-sprint.jpg)](../../docs/claude-chan/viewer-sprint.jpg) |

<details>
<summary>클로드쨩 모바일 뷰어 화면 보기</summary>

| 얼굴 확대 | 달리기 | 대기 |
| :---: | :---: | :---: |
| [![모바일에서 본 클로드쨩의 얼굴과 표정 조절 패널](../../docs/claude-chan/mobile-face.jpg)](../../docs/claude-chan/mobile-face.jpg) | [![모바일에서 옆으로 본 달리기 동작](../../docs/claude-chan/mobile-run.jpg)](../../docs/claude-chan/mobile-run.jpg) | [![모바일에서 본 클로드쨩의 대기 자세](../../docs/claude-chan/mobile-idle.jpg)](../../docs/claude-chan/mobile-idle.jpg) |

</details>

## 대기 동작

왼쪽은 낮 조명에서 본 얼굴이고 오른쪽은 노을 아래에서 본 전신입니다. 영상에서는 시점이 천천히 반대편으로 돌아갔다가 처음 위치로 돌아옵니다.

[![클로드쨩의 얼굴과 전신을 나란히 담은 3초 반복 미리보기](../../docs/claude-chan/idle.webp)](../../docs/claude-chan/idle.mp4)

[클로드쨩 대기 동작 영상 내려받기](https://raw.githubusercontent.com/papegoja/ai-chan-3d-kr/main/docs/claude-chan/idle.mp4) · MP4 · 12초 · 1920 × 1080 · 60 fps

## 블라우스와 조끼

[조끼](model/vest.mjs)의 금색 테두리는 깃에서 허리까지 좁아지다가 주머니 옆에서 다시 벌어집니다. 앞쪽 머리카락은 양쪽 길이를 다르게 잡아 금색 깃펜 장식과 어깨 위의 가는 땋은 머리가 보이도록 했습니다.

**조끼**를 확대한 뒤 **달리기**를 재생하면 어깨에서 길게 내려오는 주름과 팔꿈치 안쪽에 짧게 겹치는 주름이 보입니다. 소맷단에 모인 천은 손목 위에서 둥글게 부풀도록 만들었습니다.

![아이보리색 블라우스와 조끼의 정면, 달릴 때 팔꿈치와 소맷단에 잡히는 주름](../../docs/claude-chan/fabric.jpg)

조명이 바뀔 때 면 블라우스에는 빛이 부드럽게 퍼지고, 자주색 크라바트에는 접힌 방향을 따라 좁은 띠 모양의 윤기가 생깁니다. 조끼와 치마에는 사선으로 짜인 능직 무늬를 넣었습니다. [직물 텍스처](../geminichan/model/weave.mjs)는 GLB에 포함되어 있습니다. Blender의 셰이더 편집기에서 `Thread relief` 노드의 강도를 바꾸면 실의 요철을 조절할 수 있습니다.

옷깃 양쪽에는 금빛 잎사귀를 수놓았습니다. 크라바트 아래의 잔주름과 조끼 깃이 블라우스에 닿는 곳의 그늘은 몸판을 따라 움직입니다.

대기 동작에서는 두 발을 바닥에 붙인 채 무게중심을 옮깁니다. 치맛단은 골반을 따라 살짝 늦게 흔들립니다.

두 팔이 굽혀지는 각도에 따라 팔꿈치 안팎의 주름이 따로 접히고 펴집니다. 다섯 동작의 GLB 트랙과 Blender 액션에 `SleeveFoldLeft`와 `SleeveFoldRight` 값을 기록했습니다. Blender에서 직접 포즈를 잡을 때는 리그의 두 속성을 0에서 1 사이로 조절할 수 있습니다.

소매의 입체 주름과 그 안쪽에 드리운 그림자는 같은 [재단 패턴](../geminichan/model/folds.mjs)을 따라 만듭니다. 치마에는 허리에서 사선으로 당겨진 주름을 넣었습니다. Blender에서 블라우스 몸판과 소매, 치마 재질의 `Fold shadows` 노드에 있는 `Factor`를 바꾸면 주름의 그림자 농도가 달라집니다.

## 모델과 애니메이션

[삼면도](https://github.com/nonunsaram/ai-chan-sheets-kr/blob/414d2538895559a8115a303a0ce03f4176ad9480/characters/claudechan/original/sheets/turnaround.png)를 기준으로 조끼 단추를 두 줄로 배치했습니다. 지피쨩의 뼈대와 표정 데이터를 바탕으로 제미나이쨩의 소매 연결 방식과 치마 주름 제어를 적용했습니다.

- [앞머리와 뒷머리](model/hair.mjs)는 가닥마다 단면과 끝 모양을 따로 정했습니다. 앞머리는 머리를 따라가고, 어깨 앞으로 내려온 머리카락은 끝으로 갈수록 몸통의 움직임을 따릅니다. 긴 뒷머리는 [세 개의 뼈](model/sway.mjs)가 차례로 움직입니다.
- 머리카락과 치마의 움직임은 다섯 동작에 기록되어 있습니다. 실시간 물리 시뮬레이션을 사용하지 않으므로 새 자세를 만들 때는 머리카락과 소매가 겹치는지 확인하세요. 머리카락의 윤기와 눈동자의 반사광은 뷰어 전용 셰이더를 사용해 다른 렌더러에서는 다르게 보일 수 있습니다.
- **Blender**에서 `Claude-chan • Rig`를 선택하고 오브젝트의 사용자 정의 속성에서 `Glasses`와 `Book`을 전환하세요. 텍스트 편집기의 `Claude-chan • 사용 안내`에 동작별 프레임 범위와 카메라 사용법이 있습니다. 일반 GLB 뷰어에서는 소품을 숨긴 상태로 열립니다.

## 소스에서 다시 만들기

`npm ci`를 마쳤다면 최상위 폴더에서 아래 명령을 실행하세요. 모델을 만들 때 [GP-chan.glb](../../GP-chan.glb)를 읽습니다. 작업 결과는 `build/`에 저장됩니다.

```sh
npm run model -- claudechan
npm run build -- claudechan --from-build
npm run test:viewer -- claudechan --from-build
npm run blend -- claudechan
```

뷰어 검사에는 Playwright용 Chromium이 필요합니다. 설치되어 있지 않다면 `npx playwright install chromium`을 실행하세요. Blender 내보내기는 Blender 5.2.1에서 확인했습니다. `blender` 명령이 없다면 환경 변수 `BLENDER`에 실행 파일 경로를 지정하세요. 내보내기는 `build/Claude-chan.glb`를 우선 사용하며, 없으면 최상위 폴더의 배포용 파일을 읽습니다.

`npm test`는 저장소에 담긴 배포용 모델을, `npm run test:viewer -- claudechan`은 최상위 폴더의 뷰어를 검사합니다.
