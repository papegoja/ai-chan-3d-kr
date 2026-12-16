# 지피쨩 · GP-chan

[전체 캐릭터 목록](../../README.md) · [디자인 시트](https://github.com/nonunsaram/ai-chan-sheets-kr/tree/414d2538895559a8115a303a0ce03f4176ad9480/characters/gptchan/original) · [뷰어 화면](#뷰어-화면) · [대기 동작](#대기-동작)

은빛 단발의 지피쨩을 3D로 보고 움직여 볼 수 있습니다. 재킷과 홀터넥 차림을 오가며 같은 동작을 비교하거나, 얼굴을 확대해 시선과 표정을 조절해 보세요.

![왼쪽부터 지피쨩의 얼굴, 재킷을 입은 전신, 노을 아래에서 홀터넥 차림으로 달리는 모습](../../docs/GP-chan.jpg)

## 뷰어 열기

**`GP-chan.html`이 있다면** 파일을 두 번 클릭해 WebGL 2를 지원하는 브라우저에서 여세요. 모델과 텍스처, 재생 코드가 모두 들어 있어 이 파일 하나만 옮겨도 오프라인에서 실행할 수 있습니다.

**처음 저장소를 복제했다면** Node.js 22 이상과 npm을 설치하고 저장소 최상위 폴더에서 아래 명령을 실행하세요.

```sh
npm ci
npm run build -- gptchan
```

완성된 `GP-chan.html`은 저장소 최상위 폴더에 생깁니다. 이 파일은 두 모델을 한 번 더 담고 있어 Git에서 제외했습니다. 뷰어만 만들 때는 Blender와 Python이 필요 없습니다.

## 둘러보기

- **전신과 얼굴** · 마우스 왼쪽 버튼을 누른 채 드래그하면 시점이 회전하고, 오른쪽 버튼을 누른 채 드래그하면 화면이 이동합니다. 마우스 휠이나 터치 화면의 두 손가락으로 확대하거나 축소하세요.
- **동작** · 대기, 산책, 걷기, 달리기, 전력 질주 중 하나를 고르세요. **연속 동작**을 누르면 출발부터 방향 전환과 정지까지 12초 동안 이어집니다. **재생 위치**를 움직이면 원하는 순간에 멈춥니다.
- **표정** · **얼굴**을 누르고 **자동 표정**을 끄면 눈 감기, 미소, 시선을 직접 조절하기 쉽습니다. 표정 목록에서 윙크나 말하기도 선택할 수 있습니다.
- **자세** · **부위 확대**에서 쇄골이나 무릎처럼 살펴볼 곳을 고르면 카메라가 움직임을 따라갑니다. **자세 보정**을 켜고 끄면 같은 동작에서 관절 주변의 형태가 어떻게 달라지는지 볼 수 있습니다.
- **정밀도** · 가까이에서 볼 때는 **정밀**을, 재생이 느릴 때는 **간소화**를 선택하세요.

| 단축키 | 기능 |
| --- | --- |
| 스페이스바 | 재생 또는 일시 정지 |
| J | 재킷과 홀터넥 전환 |
| L | 낮 → 노을 → 밤 순으로 조명 전환 |
| M | 스튜디오와 클래식 재질 전환 |
| P | 스튜디오 재질에서 얼굴 조명 켜기 또는 끄기 |
| R | 푸른빛과 장밋빛 아이섀도 전환 |
| C | 색을 빼고 모델의 형태를 보는 클레이 모드 전환 |

원하는 구도에서 바로 열려면 주소 표시줄의 `GP-chan.html` 뒤에 `#Pose/0/head/27/2`를 붙여 보세요. 얼굴이 살짝 돌아간 상태로 열립니다. `?light=sunset#Run/0.23/body/65/3/color/halter`를 붙이면 노을 아래에서 홀터넥 차림으로 달리는 장면을 볼 수 있습니다.

## 뷰어 화면

| 옅은 미소 · 얼굴 확대 | 재킷 뒷면 · 후드 확대 |
| :---: | :---: |
| [![낮 조명에서 옅은 미소를 짓는 지피쨩과 표정 조절 패널](../../docs/gp-chan/viewer-face.jpg)](../../docs/gp-chan/viewer-face.jpg) | [![재킷의 후드와 등판 로고를 뒤에서 본 모습](../../docs/gp-chan/viewer-hood.jpg)](../../docs/gp-chan/viewer-hood.jpg) |
| **밤 · 홀터넥 차림으로 전력 질주** | **노을 · 재킷을 입고 달리기** |
| [![밤 조명에서 홀터넥 차림으로 전력 질주하는 지피쨩](../../docs/gp-chan/viewer-sprint.jpg)](../../docs/gp-chan/viewer-sprint.jpg) | [![노을을 배경으로 재킷을 입고 달리는 지피쨩의 옆모습](../../docs/gp-chan/viewer-run.jpg)](../../docs/gp-chan/viewer-run.jpg) |

<details>
<summary>지피쨩 모바일 뷰어 화면 보기</summary>

| 얼굴 확대 | 달리기 | 대기 |
| :---: | :---: | :---: |
| [![모바일 뷰어에서 얼굴을 확대한 모습과 하단 표정 조절 패널](../../docs/gp-chan/mobile-face.jpg)](../../docs/gp-chan/mobile-face.jpg) | [![모바일 뷰어에서 노을을 배경으로 달리는 모습](../../docs/gp-chan/mobile-run.jpg)](../../docs/gp-chan/mobile-run.jpg) | [![모바일 뷰어에서 밤 조명으로 본 대기 자세](../../docs/gp-chan/mobile-idle.jpg)](../../docs/gp-chan/mobile-idle.jpg) |

</details>

## 대기 동작

왼쪽에서는 얼굴을 가까이, 오른쪽에서는 재킷을 입은 전신을 볼 수 있습니다. 카메라가 옆으로 돌 때 시선과 옷자락의 움직임을 살펴보세요.

[![지피쨩의 대기 동작을 두 시점에서 담은 3초 반복 미리보기](../../docs/gp-chan/idle.webp)](../../docs/gp-chan/idle.mp4)

[지피쨩 대기 동작 영상 내려받기](https://raw.githubusercontent.com/papegoja/ai-chan-3d-kr/main/docs/gp-chan/idle.mp4) · MP4 · 12초 · 1920 × 1080 · 60 fps

## 모델 편집하기

| 파일 | 용도 |
| --- | --- |
| [GP-chan.blend](../../GP-chan.blend) | 뼈대, 표정, 의상, 카메라와 텍스처가 들어 있는 Blender 작업 파일 |
| [GP-chan.glb](../../GP-chan.glb) | 94개의 뼈와 5개의 애니메이션을 담은 정밀 모델 |
| [GP-chan-far.glb](../../assets/GP-chan-far.glb) | 같은 뼈대와 동작을 사용하는 간소화 모델 |

Blender에서 **GP-chan • Rig**를 선택하고 **오브젝트 속성 → 사용자 정의 속성**을 여세요. `Jacket`으로 의상을, `RedShadow`로 아이섀도 색을 바꿀 수 있습니다. 눈과 머리카락의 빛은 `EyeLight`와 `LockLight`로 조절합니다. **Scripting** 작업 공간에서 [사용 안내](blender/guide.txt)를 읽을 수 있습니다.

웹 뷰어는 자체 셰이더로 얼굴과 머리카락, 원단을 표현합니다. 다른 프로그램에서 GLB를 열면 재질과 조명이 다르게 보일 수 있습니다. 의상 전환을 직접 구현할 때는 노드의 `extras.wardrobe` 값이 `jacket` 또는 `halter`인 항목 중 선택한 쪽만 표시하고, 이 값이 없는 항목은 항상 표시하세요.

## 소스에서 다시 만들기

아래 명령은 모두 저장소 최상위 폴더에서 실행합니다. `build/`도 이 폴더를 기준으로 합니다.

[viewer/](viewer/)에는 한국어 화면과 재생 코드, 셰이더가 있습니다. [model/](model/)에는 체형과 의상, 자세 보정을 계산하는 코드가 있고 [model/assets/](model/assets/)에는 뼈대와 머리, 장신구, 재킷을 구성하는 데 필요한 입력 파일이 있습니다.

| 명령 | 결과 |
| --- | --- |
| `npm run model -- gptchan` | `build/`에 정밀 모델과 간소화 모델을 생성합니다. Python 3와 NumPy가 필요합니다. |
| `npm run build -- gptchan --from-build` | 새로 만든 두 모델로 `build/GP-chan.html`을 만듭니다. |
| `npm run blend -- gptchan` | `build/GP-chan.glb`가 있으면 그 파일을, 없으면 저장소의 `GP-chan.glb`를 읽어 `build/GP-chan.blend`를 만듭니다. |
| `npm test` | 캐릭터 선택과 배포용 GLB 두 파일의 형식, 뼈대, 의상, 동작을 검사합니다. |
| `npm run test:viewer -- gptchan` | 최상위 폴더의 `GP-chan.html`을 Chromium에서 오프라인으로 검사합니다. `--from-build`를 덧붙이면 `build/GP-chan.html`을 검사합니다. |

모델을 다시 만들 때는 NumPy를 설치한 가상 환경을 활성화하거나 `PYTHON` 환경 변수로 실행 파일을 지정하세요. Blender 작업 파일을 만들 때는 터미널에서 `blender`를 실행할 수 있도록 설정하거나 `BLENDER` 환경 변수에 실행 파일 경로를 지정하세요. 뷰어 검사에 필요한 브라우저는 `npx playwright install chromium`으로 설치합니다.

Node.js 26.10.0, Python 3.14.6, NumPy 2.5.5, Blender 5.2.1에서 빌드를 확인했습니다.

## 디자인과 출처

지피쨩은 nonunsaram의 [한국 AI 캐릭터 시트 중 GPT-chan 원안](https://github.com/nonunsaram/ai-chan-sheets-kr/tree/414d2538895559a8115a303a0ce03f4176ad9480/characters/gptchan/original)을 바탕으로 만든 비공식 팬 작품입니다. [원작 크레딧](https://github.com/nonunsaram/ai-chan-sheets-kr/blob/414d2538895559a8115a303a0ce03f4176ad9480/CREDITS.md)에 탈모는범죄 님과 훈서기 님이 소개되어 있습니다.

원본 시트 저장소의 [CC0 선언](../../licenses/ai-chan-sheets-kr.txt)은 해당 저장소의 자체 기여분에 적용됩니다. 제삼자의 캐릭터와 상표에 대한 권리는 각 권리자에게 있습니다. 뷰어에 포함된 Three.js에는 [MIT 라이선스](../../licenses/three.txt)가 적용됩니다.
