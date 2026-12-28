# 离线 PSD 读取器

只打包 [ag-psd](https://github.com/Agamnentzar/ag-psd) 的读取入口。播放器本地解码，无需安装 Node 或访问网络。第三方声明见 LICENSE-psd.txt。

在本目录下用空临时目录重新生成。生成文件只包含第三方代码。

```sh
dest="$PWD"
work=$(mktemp -d)
cd "$work"
npm install --prefix . --ignore-scripts ag-psd@34.4.1 esbuild@0.25.12 pako@2.1.0 base64-js@1.5.1
echo 'export { createReader, readPsd, getLayerImageData, getLayerMaskImageData } from "ag-psd/src/psdReader";' > reader.ts
./node_modules/.bin/esbuild reader.ts --bundle --minify --platform=browser --global-name=AgPsd --outfile="$dest/psd-reader.js"
```
