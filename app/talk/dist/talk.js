"use strict";
(() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
    // If the importer is in node compatibility mode or this is not an ESM
    // file that has been converted to a CommonJS file using a Babel-
    // compatible transform (i.e. "__esModule" has not been set), then set
    // "default" to the CommonJS "module.exports" for node compatibility.
    isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
    mod
  ));

  // node_modules/qrcode-generator/qrcode.js
  var require_qrcode = __commonJS({
    "node_modules/qrcode-generator/qrcode.js"(exports, module) {
      var qrcode2 = (function() {
        var qrcode3 = function(typeNumber, errorCorrectionLevel) {
          var PAD0 = 236;
          var PAD1 = 17;
          var _typeNumber = typeNumber;
          var _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
          var _modules = null;
          var _moduleCount = 0;
          var _dataCache = null;
          var _dataList = [];
          var _this = {};
          var makeImpl = function(test, maskPattern) {
            _moduleCount = _typeNumber * 4 + 17;
            _modules = (function(moduleCount) {
              var modules = new Array(moduleCount);
              for (var row = 0; row < moduleCount; row += 1) {
                modules[row] = new Array(moduleCount);
                for (var col = 0; col < moduleCount; col += 1) {
                  modules[row][col] = null;
                }
              }
              return modules;
            })(_moduleCount);
            setupPositionProbePattern(0, 0);
            setupPositionProbePattern(_moduleCount - 7, 0);
            setupPositionProbePattern(0, _moduleCount - 7);
            setupPositionAdjustPattern();
            setupTimingPattern();
            setupTypeInfo(test, maskPattern);
            if (_typeNumber >= 7) {
              setupTypeNumber(test);
            }
            if (_dataCache == null) {
              _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
            }
            mapData(_dataCache, maskPattern);
          };
          var setupPositionProbePattern = function(row, col) {
            for (var r = -1; r <= 7; r += 1) {
              if (row + r <= -1 || _moduleCount <= row + r) continue;
              for (var c = -1; c <= 7; c += 1) {
                if (col + c <= -1 || _moduleCount <= col + c) continue;
                if (0 <= r && r <= 6 && (c == 0 || c == 6) || 0 <= c && c <= 6 && (r == 0 || r == 6) || 2 <= r && r <= 4 && 2 <= c && c <= 4) {
                  _modules[row + r][col + c] = true;
                } else {
                  _modules[row + r][col + c] = false;
                }
              }
            }
          };
          var getBestMaskPattern = function() {
            var minLostPoint = 0;
            var pattern = 0;
            for (var i = 0; i < 8; i += 1) {
              makeImpl(true, i);
              var lostPoint = QRUtil.getLostPoint(_this);
              if (i == 0 || minLostPoint > lostPoint) {
                minLostPoint = lostPoint;
                pattern = i;
              }
            }
            return pattern;
          };
          var setupTimingPattern = function() {
            for (var r = 8; r < _moduleCount - 8; r += 1) {
              if (_modules[r][6] != null) {
                continue;
              }
              _modules[r][6] = r % 2 == 0;
            }
            for (var c = 8; c < _moduleCount - 8; c += 1) {
              if (_modules[6][c] != null) {
                continue;
              }
              _modules[6][c] = c % 2 == 0;
            }
          };
          var setupPositionAdjustPattern = function() {
            var pos = QRUtil.getPatternPosition(_typeNumber);
            for (var i = 0; i < pos.length; i += 1) {
              for (var j2 = 0; j2 < pos.length; j2 += 1) {
                var row = pos[i];
                var col = pos[j2];
                if (_modules[row][col] != null) {
                  continue;
                }
                for (var r = -2; r <= 2; r += 1) {
                  for (var c = -2; c <= 2; c += 1) {
                    if (r == -2 || r == 2 || c == -2 || c == 2 || r == 0 && c == 0) {
                      _modules[row + r][col + c] = true;
                    } else {
                      _modules[row + r][col + c] = false;
                    }
                  }
                }
              }
            }
          };
          var setupTypeNumber = function(test) {
            var bits = QRUtil.getBCHTypeNumber(_typeNumber);
            for (var i = 0; i < 18; i += 1) {
              var mod = !test && (bits >> i & 1) == 1;
              _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
            }
            for (var i = 0; i < 18; i += 1) {
              var mod = !test && (bits >> i & 1) == 1;
              _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
            }
          };
          var setupTypeInfo = function(test, maskPattern) {
            var data = _errorCorrectionLevel << 3 | maskPattern;
            var bits = QRUtil.getBCHTypeInfo(data);
            for (var i = 0; i < 15; i += 1) {
              var mod = !test && (bits >> i & 1) == 1;
              if (i < 6) {
                _modules[i][8] = mod;
              } else if (i < 8) {
                _modules[i + 1][8] = mod;
              } else {
                _modules[_moduleCount - 15 + i][8] = mod;
              }
            }
            for (var i = 0; i < 15; i += 1) {
              var mod = !test && (bits >> i & 1) == 1;
              if (i < 8) {
                _modules[8][_moduleCount - i - 1] = mod;
              } else if (i < 9) {
                _modules[8][15 - i - 1 + 1] = mod;
              } else {
                _modules[8][15 - i - 1] = mod;
              }
            }
            _modules[_moduleCount - 8][8] = !test;
          };
          var mapData = function(data, maskPattern) {
            var inc = -1;
            var row = _moduleCount - 1;
            var bitIndex = 7;
            var byteIndex = 0;
            var maskFunc = QRUtil.getMaskFunction(maskPattern);
            for (var col = _moduleCount - 1; col > 0; col -= 2) {
              if (col == 6) col -= 1;
              while (true) {
                for (var c = 0; c < 2; c += 1) {
                  if (_modules[row][col - c] == null) {
                    var dark = false;
                    if (byteIndex < data.length) {
                      dark = (data[byteIndex] >>> bitIndex & 1) == 1;
                    }
                    var mask = maskFunc(row, col - c);
                    if (mask) {
                      dark = !dark;
                    }
                    _modules[row][col - c] = dark;
                    bitIndex -= 1;
                    if (bitIndex == -1) {
                      byteIndex += 1;
                      bitIndex = 7;
                    }
                  }
                }
                row += inc;
                if (row < 0 || _moduleCount <= row) {
                  row -= inc;
                  inc = -inc;
                  break;
                }
              }
            }
          };
          var createBytes = function(buffer, rsBlocks) {
            var offset = 0;
            var maxDcCount = 0;
            var maxEcCount = 0;
            var dcdata = new Array(rsBlocks.length);
            var ecdata = new Array(rsBlocks.length);
            for (var r = 0; r < rsBlocks.length; r += 1) {
              var dcCount = rsBlocks[r].dataCount;
              var ecCount = rsBlocks[r].totalCount - dcCount;
              maxDcCount = Math.max(maxDcCount, dcCount);
              maxEcCount = Math.max(maxEcCount, ecCount);
              dcdata[r] = new Array(dcCount);
              for (var i = 0; i < dcdata[r].length; i += 1) {
                dcdata[r][i] = 255 & buffer.getBuffer()[i + offset];
              }
              offset += dcCount;
              var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
              var rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);
              var modPoly = rawPoly.mod(rsPoly);
              ecdata[r] = new Array(rsPoly.getLength() - 1);
              for (var i = 0; i < ecdata[r].length; i += 1) {
                var modIndex = i + modPoly.getLength() - ecdata[r].length;
                ecdata[r][i] = modIndex >= 0 ? modPoly.getAt(modIndex) : 0;
              }
            }
            var totalCodeCount = 0;
            for (var i = 0; i < rsBlocks.length; i += 1) {
              totalCodeCount += rsBlocks[i].totalCount;
            }
            var data = new Array(totalCodeCount);
            var index = 0;
            for (var i = 0; i < maxDcCount; i += 1) {
              for (var r = 0; r < rsBlocks.length; r += 1) {
                if (i < dcdata[r].length) {
                  data[index] = dcdata[r][i];
                  index += 1;
                }
              }
            }
            for (var i = 0; i < maxEcCount; i += 1) {
              for (var r = 0; r < rsBlocks.length; r += 1) {
                if (i < ecdata[r].length) {
                  data[index] = ecdata[r][i];
                  index += 1;
                }
              }
            }
            return data;
          };
          var createData = function(typeNumber2, errorCorrectionLevel2, dataList) {
            var rsBlocks = QRRSBlock.getRSBlocks(typeNumber2, errorCorrectionLevel2);
            var buffer = qrBitBuffer();
            for (var i = 0; i < dataList.length; i += 1) {
              var data = dataList[i];
              buffer.put(data.getMode(), 4);
              buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber2));
              data.write(buffer);
            }
            var totalDataCount = 0;
            for (var i = 0; i < rsBlocks.length; i += 1) {
              totalDataCount += rsBlocks[i].dataCount;
            }
            if (buffer.getLengthInBits() > totalDataCount * 8) {
              throw "code length overflow. (" + buffer.getLengthInBits() + ">" + totalDataCount * 8 + ")";
            }
            if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
              buffer.put(0, 4);
            }
            while (buffer.getLengthInBits() % 8 != 0) {
              buffer.putBit(false);
            }
            while (true) {
              if (buffer.getLengthInBits() >= totalDataCount * 8) {
                break;
              }
              buffer.put(PAD0, 8);
              if (buffer.getLengthInBits() >= totalDataCount * 8) {
                break;
              }
              buffer.put(PAD1, 8);
            }
            return createBytes(buffer, rsBlocks);
          };
          _this.addData = function(data, mode) {
            mode = mode || "Byte";
            var newData = null;
            switch (mode) {
              case "Numeric":
                newData = qrNumber(data);
                break;
              case "Alphanumeric":
                newData = qrAlphaNum(data);
                break;
              case "Byte":
                newData = qr8BitByte(data);
                break;
              case "Kanji":
                newData = qrKanji(data);
                break;
              default:
                throw "mode:" + mode;
            }
            _dataList.push(newData);
            _dataCache = null;
          };
          _this.isDark = function(row, col) {
            if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
              throw row + "," + col;
            }
            return _modules[row][col];
          };
          _this.getModuleCount = function() {
            return _moduleCount;
          };
          _this.make = function() {
            if (_typeNumber < 1) {
              var typeNumber2 = 1;
              for (; typeNumber2 < 40; typeNumber2++) {
                var rsBlocks = QRRSBlock.getRSBlocks(typeNumber2, _errorCorrectionLevel);
                var buffer = qrBitBuffer();
                for (var i = 0; i < _dataList.length; i++) {
                  var data = _dataList[i];
                  buffer.put(data.getMode(), 4);
                  buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber2));
                  data.write(buffer);
                }
                var totalDataCount = 0;
                for (var i = 0; i < rsBlocks.length; i++) {
                  totalDataCount += rsBlocks[i].dataCount;
                }
                if (buffer.getLengthInBits() <= totalDataCount * 8) {
                  break;
                }
              }
              _typeNumber = typeNumber2;
            }
            makeImpl(false, getBestMaskPattern());
          };
          _this.createTableTag = function(cellSize, margin) {
            cellSize = cellSize || 2;
            margin = typeof margin == "undefined" ? cellSize * 4 : margin;
            var qrHtml = "";
            qrHtml += '<table style="';
            qrHtml += " border-width: 0px; border-style: none;";
            qrHtml += " border-collapse: collapse;";
            qrHtml += " padding: 0px; margin: " + margin + "px;";
            qrHtml += '">';
            qrHtml += "<tbody>";
            for (var r = 0; r < _this.getModuleCount(); r += 1) {
              qrHtml += "<tr>";
              for (var c = 0; c < _this.getModuleCount(); c += 1) {
                qrHtml += '<td style="';
                qrHtml += " border-width: 0px; border-style: none;";
                qrHtml += " border-collapse: collapse;";
                qrHtml += " padding: 0px; margin: 0px;";
                qrHtml += " width: " + cellSize + "px;";
                qrHtml += " height: " + cellSize + "px;";
                qrHtml += " background-color: ";
                qrHtml += _this.isDark(r, c) ? "#000000" : "#ffffff";
                qrHtml += ";";
                qrHtml += '"/>';
              }
              qrHtml += "</tr>";
            }
            qrHtml += "</tbody>";
            qrHtml += "</table>";
            return qrHtml;
          };
          _this.createSvgTag = function(cellSize, margin, alt, title2) {
            var opts = {};
            if (typeof arguments[0] == "object") {
              opts = arguments[0];
              cellSize = opts.cellSize;
              margin = opts.margin;
              alt = opts.alt;
              title2 = opts.title;
            }
            cellSize = cellSize || 2;
            margin = typeof margin == "undefined" ? cellSize * 4 : margin;
            alt = typeof alt === "string" ? { text: alt } : alt || {};
            alt.text = alt.text || null;
            alt.id = alt.text ? alt.id || "qrcode-description" : null;
            title2 = typeof title2 === "string" ? { text: title2 } : title2 || {};
            title2.text = title2.text || null;
            title2.id = title2.text ? title2.id || "qrcode-title" : null;
            var size2 = _this.getModuleCount() * cellSize + margin * 2;
            var c, mc, r, mr, qrSvg = "", rect;
            rect = "l" + cellSize + ",0 0," + cellSize + " -" + cellSize + ",0 0,-" + cellSize + "z ";
            qrSvg += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
            qrSvg += !opts.scalable ? ' width="' + size2 + 'px" height="' + size2 + 'px"' : "";
            qrSvg += ' viewBox="0 0 ' + size2 + " " + size2 + '" ';
            qrSvg += ' preserveAspectRatio="xMinYMin meet"';
            qrSvg += title2.text || alt.text ? ' role="img" aria-labelledby="' + escapeXml([title2.id, alt.id].join(" ").trim()) + '"' : "";
            qrSvg += ">";
            qrSvg += title2.text ? '<title id="' + escapeXml(title2.id) + '">' + escapeXml(title2.text) + "</title>" : "";
            qrSvg += alt.text ? '<description id="' + escapeXml(alt.id) + '">' + escapeXml(alt.text) + "</description>" : "";
            qrSvg += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
            qrSvg += '<path d="';
            for (r = 0; r < _this.getModuleCount(); r += 1) {
              mr = r * cellSize + margin;
              for (c = 0; c < _this.getModuleCount(); c += 1) {
                if (_this.isDark(r, c)) {
                  mc = c * cellSize + margin;
                  qrSvg += "M" + mc + "," + mr + rect;
                }
              }
            }
            qrSvg += '" stroke="transparent" fill="black"/>';
            qrSvg += "</svg>";
            return qrSvg;
          };
          _this.createDataURL = function(cellSize, margin) {
            cellSize = cellSize || 2;
            margin = typeof margin == "undefined" ? cellSize * 4 : margin;
            var size2 = _this.getModuleCount() * cellSize + margin * 2;
            var min = margin;
            var max = size2 - margin;
            return createDataURL(size2, size2, function(x2, y2) {
              if (min <= x2 && x2 < max && min <= y2 && y2 < max) {
                var c = Math.floor((x2 - min) / cellSize);
                var r = Math.floor((y2 - min) / cellSize);
                return _this.isDark(r, c) ? 0 : 1;
              } else {
                return 1;
              }
            });
          };
          _this.createImgTag = function(cellSize, margin, alt) {
            cellSize = cellSize || 2;
            margin = typeof margin == "undefined" ? cellSize * 4 : margin;
            var size2 = _this.getModuleCount() * cellSize + margin * 2;
            var img = "";
            img += "<img";
            img += ' src="';
            img += _this.createDataURL(cellSize, margin);
            img += '"';
            img += ' width="';
            img += size2;
            img += '"';
            img += ' height="';
            img += size2;
            img += '"';
            if (alt) {
              img += ' alt="';
              img += escapeXml(alt);
              img += '"';
            }
            img += "/>";
            return img;
          };
          var escapeXml = function(s) {
            var escaped = "";
            for (var i = 0; i < s.length; i += 1) {
              var c = s.charAt(i);
              switch (c) {
                case "<":
                  escaped += "&lt;";
                  break;
                case ">":
                  escaped += "&gt;";
                  break;
                case "&":
                  escaped += "&amp;";
                  break;
                case '"':
                  escaped += "&quot;";
                  break;
                default:
                  escaped += c;
                  break;
              }
            }
            return escaped;
          };
          var _createHalfASCII = function(margin) {
            var cellSize = 1;
            margin = typeof margin == "undefined" ? cellSize * 2 : margin;
            var size2 = _this.getModuleCount() * cellSize + margin * 2;
            var min = margin;
            var max = size2 - margin;
            var y2, x2, r1, r2, p;
            var blocks = {
              "██": "█",
              "█ ": "▀",
              " █": "▄",
              "  ": " "
            };
            var blocksLastLineNoMargin = {
              "██": "▀",
              "█ ": "▀",
              " █": " ",
              "  ": " "
            };
            var ascii = "";
            for (y2 = 0; y2 < size2; y2 += 2) {
              r1 = Math.floor((y2 - min) / cellSize);
              r2 = Math.floor((y2 + 1 - min) / cellSize);
              for (x2 = 0; x2 < size2; x2 += 1) {
                p = "█";
                if (min <= x2 && x2 < max && min <= y2 && y2 < max && _this.isDark(r1, Math.floor((x2 - min) / cellSize))) {
                  p = " ";
                }
                if (min <= x2 && x2 < max && min <= y2 + 1 && y2 + 1 < max && _this.isDark(r2, Math.floor((x2 - min) / cellSize))) {
                  p += " ";
                } else {
                  p += "█";
                }
                ascii += margin < 1 && y2 + 1 >= max ? blocksLastLineNoMargin[p] : blocks[p];
              }
              ascii += "\n";
            }
            if (size2 % 2 && margin > 0) {
              return ascii.substring(0, ascii.length - size2 - 1) + Array(size2 + 1).join("▀");
            }
            return ascii.substring(0, ascii.length - 1);
          };
          _this.createASCII = function(cellSize, margin) {
            cellSize = cellSize || 1;
            if (cellSize < 2) {
              return _createHalfASCII(margin);
            }
            cellSize -= 1;
            margin = typeof margin == "undefined" ? cellSize * 2 : margin;
            var size2 = _this.getModuleCount() * cellSize + margin * 2;
            var min = margin;
            var max = size2 - margin;
            var y2, x2, r, p;
            var white = Array(cellSize + 1).join("██");
            var black = Array(cellSize + 1).join("  ");
            var ascii = "";
            var line = "";
            for (y2 = 0; y2 < size2; y2 += 1) {
              r = Math.floor((y2 - min) / cellSize);
              line = "";
              for (x2 = 0; x2 < size2; x2 += 1) {
                p = 1;
                if (min <= x2 && x2 < max && min <= y2 && y2 < max && _this.isDark(r, Math.floor((x2 - min) / cellSize))) {
                  p = 0;
                }
                line += p ? white : black;
              }
              for (r = 0; r < cellSize; r += 1) {
                ascii += line + "\n";
              }
            }
            return ascii.substring(0, ascii.length - 1);
          };
          _this.renderTo2dContext = function(context, cellSize) {
            cellSize = cellSize || 2;
            var length = _this.getModuleCount();
            for (var row = 0; row < length; row++) {
              for (var col = 0; col < length; col++) {
                context.fillStyle = _this.isDark(row, col) ? "black" : "white";
                context.fillRect(row * cellSize, col * cellSize, cellSize, cellSize);
              }
            }
          };
          return _this;
        };
        qrcode3.stringToBytesFuncs = {
          "default": function(s) {
            var bytes = [];
            for (var i = 0; i < s.length; i += 1) {
              var c = s.charCodeAt(i);
              bytes.push(c & 255);
            }
            return bytes;
          }
        };
        qrcode3.stringToBytes = qrcode3.stringToBytesFuncs["default"];
        qrcode3.createStringToBytes = function(unicodeData, numChars) {
          var unicodeMap = (function() {
            var bin = base64DecodeInputStream(unicodeData);
            var read2 = function() {
              var b = bin.read();
              if (b == -1) throw "eof";
              return b;
            };
            var count = 0;
            var unicodeMap2 = {};
            while (true) {
              var b0 = bin.read();
              if (b0 == -1) break;
              var b1 = read2();
              var b2 = read2();
              var b3 = read2();
              var k2 = String.fromCharCode(b0 << 8 | b1);
              var v = b2 << 8 | b3;
              unicodeMap2[k2] = v;
              count += 1;
            }
            if (count != numChars) {
              throw count + " != " + numChars;
            }
            return unicodeMap2;
          })();
          var unknownChar = "?".charCodeAt(0);
          return function(s) {
            var bytes = [];
            for (var i = 0; i < s.length; i += 1) {
              var c = s.charCodeAt(i);
              if (c < 128) {
                bytes.push(c);
              } else {
                var b = unicodeMap[s.charAt(i)];
                if (typeof b == "number") {
                  if ((b & 255) == b) {
                    bytes.push(b);
                  } else {
                    bytes.push(b >>> 8);
                    bytes.push(b & 255);
                  }
                } else {
                  bytes.push(unknownChar);
                }
              }
            }
            return bytes;
          };
        };
        var QRMode = {
          MODE_NUMBER: 1 << 0,
          MODE_ALPHA_NUM: 1 << 1,
          MODE_8BIT_BYTE: 1 << 2,
          MODE_KANJI: 1 << 3
        };
        var QRErrorCorrectionLevel = {
          L: 1,
          M: 0,
          Q: 3,
          H: 2
        };
        var QRMaskPattern = {
          PATTERN000: 0,
          PATTERN001: 1,
          PATTERN010: 2,
          PATTERN011: 3,
          PATTERN100: 4,
          PATTERN101: 5,
          PATTERN110: 6,
          PATTERN111: 7
        };
        var QRUtil = (function() {
          var PATTERN_POSITION_TABLE = [
            [],
            [6, 18],
            [6, 22],
            [6, 26],
            [6, 30],
            [6, 34],
            [6, 22, 38],
            [6, 24, 42],
            [6, 26, 46],
            [6, 28, 50],
            [6, 30, 54],
            [6, 32, 58],
            [6, 34, 62],
            [6, 26, 46, 66],
            [6, 26, 48, 70],
            [6, 26, 50, 74],
            [6, 30, 54, 78],
            [6, 30, 56, 82],
            [6, 30, 58, 86],
            [6, 34, 62, 90],
            [6, 28, 50, 72, 94],
            [6, 26, 50, 74, 98],
            [6, 30, 54, 78, 102],
            [6, 28, 54, 80, 106],
            [6, 32, 58, 84, 110],
            [6, 30, 58, 86, 114],
            [6, 34, 62, 90, 118],
            [6, 26, 50, 74, 98, 122],
            [6, 30, 54, 78, 102, 126],
            [6, 26, 52, 78, 104, 130],
            [6, 30, 56, 82, 108, 134],
            [6, 34, 60, 86, 112, 138],
            [6, 30, 58, 86, 114, 142],
            [6, 34, 62, 90, 118, 146],
            [6, 30, 54, 78, 102, 126, 150],
            [6, 24, 50, 76, 102, 128, 154],
            [6, 28, 54, 80, 106, 132, 158],
            [6, 32, 58, 84, 110, 136, 162],
            [6, 26, 54, 82, 110, 138, 166],
            [6, 30, 58, 86, 114, 142, 170]
          ];
          var G15 = 1 << 10 | 1 << 8 | 1 << 5 | 1 << 4 | 1 << 2 | 1 << 1 | 1 << 0;
          var G18 = 1 << 12 | 1 << 11 | 1 << 10 | 1 << 9 | 1 << 8 | 1 << 5 | 1 << 2 | 1 << 0;
          var G15_MASK = 1 << 14 | 1 << 12 | 1 << 10 | 1 << 4 | 1 << 1;
          var _this = {};
          var getBCHDigit = function(data) {
            var digit = 0;
            while (data != 0) {
              digit += 1;
              data >>>= 1;
            }
            return digit;
          };
          _this.getBCHTypeInfo = function(data) {
            var d = data << 10;
            while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
              d ^= G15 << getBCHDigit(d) - getBCHDigit(G15);
            }
            return (data << 10 | d) ^ G15_MASK;
          };
          _this.getBCHTypeNumber = function(data) {
            var d = data << 12;
            while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
              d ^= G18 << getBCHDigit(d) - getBCHDigit(G18);
            }
            return data << 12 | d;
          };
          _this.getPatternPosition = function(typeNumber) {
            return PATTERN_POSITION_TABLE[typeNumber - 1];
          };
          _this.getMaskFunction = function(maskPattern) {
            switch (maskPattern) {
              case QRMaskPattern.PATTERN000:
                return function(i, j2) {
                  return (i + j2) % 2 == 0;
                };
              case QRMaskPattern.PATTERN001:
                return function(i, j2) {
                  return i % 2 == 0;
                };
              case QRMaskPattern.PATTERN010:
                return function(i, j2) {
                  return j2 % 3 == 0;
                };
              case QRMaskPattern.PATTERN011:
                return function(i, j2) {
                  return (i + j2) % 3 == 0;
                };
              case QRMaskPattern.PATTERN100:
                return function(i, j2) {
                  return (Math.floor(i / 2) + Math.floor(j2 / 3)) % 2 == 0;
                };
              case QRMaskPattern.PATTERN101:
                return function(i, j2) {
                  return i * j2 % 2 + i * j2 % 3 == 0;
                };
              case QRMaskPattern.PATTERN110:
                return function(i, j2) {
                  return (i * j2 % 2 + i * j2 % 3) % 2 == 0;
                };
              case QRMaskPattern.PATTERN111:
                return function(i, j2) {
                  return (i * j2 % 3 + (i + j2) % 2) % 2 == 0;
                };
              default:
                throw "bad maskPattern:" + maskPattern;
            }
          };
          _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
            var a = qrPolynomial([1], 0);
            for (var i = 0; i < errorCorrectLength; i += 1) {
              a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0));
            }
            return a;
          };
          _this.getLengthInBits = function(mode, type) {
            if (1 <= type && type < 10) {
              switch (mode) {
                case QRMode.MODE_NUMBER:
                  return 10;
                case QRMode.MODE_ALPHA_NUM:
                  return 9;
                case QRMode.MODE_8BIT_BYTE:
                  return 8;
                case QRMode.MODE_KANJI:
                  return 8;
                default:
                  throw "mode:" + mode;
              }
            } else if (type < 27) {
              switch (mode) {
                case QRMode.MODE_NUMBER:
                  return 12;
                case QRMode.MODE_ALPHA_NUM:
                  return 11;
                case QRMode.MODE_8BIT_BYTE:
                  return 16;
                case QRMode.MODE_KANJI:
                  return 10;
                default:
                  throw "mode:" + mode;
              }
            } else if (type < 41) {
              switch (mode) {
                case QRMode.MODE_NUMBER:
                  return 14;
                case QRMode.MODE_ALPHA_NUM:
                  return 13;
                case QRMode.MODE_8BIT_BYTE:
                  return 16;
                case QRMode.MODE_KANJI:
                  return 12;
                default:
                  throw "mode:" + mode;
              }
            } else {
              throw "type:" + type;
            }
          };
          _this.getLostPoint = function(qrcode4) {
            var moduleCount = qrcode4.getModuleCount();
            var lostPoint = 0;
            for (var row = 0; row < moduleCount; row += 1) {
              for (var col = 0; col < moduleCount; col += 1) {
                var sameCount = 0;
                var dark = qrcode4.isDark(row, col);
                for (var r = -1; r <= 1; r += 1) {
                  if (row + r < 0 || moduleCount <= row + r) {
                    continue;
                  }
                  for (var c = -1; c <= 1; c += 1) {
                    if (col + c < 0 || moduleCount <= col + c) {
                      continue;
                    }
                    if (r == 0 && c == 0) {
                      continue;
                    }
                    if (dark == qrcode4.isDark(row + r, col + c)) {
                      sameCount += 1;
                    }
                  }
                }
                if (sameCount > 5) {
                  lostPoint += 3 + sameCount - 5;
                }
              }
            }
            ;
            for (var row = 0; row < moduleCount - 1; row += 1) {
              for (var col = 0; col < moduleCount - 1; col += 1) {
                var count = 0;
                if (qrcode4.isDark(row, col)) count += 1;
                if (qrcode4.isDark(row + 1, col)) count += 1;
                if (qrcode4.isDark(row, col + 1)) count += 1;
                if (qrcode4.isDark(row + 1, col + 1)) count += 1;
                if (count == 0 || count == 4) {
                  lostPoint += 3;
                }
              }
            }
            for (var row = 0; row < moduleCount; row += 1) {
              for (var col = 0; col < moduleCount - 6; col += 1) {
                if (qrcode4.isDark(row, col) && !qrcode4.isDark(row, col + 1) && qrcode4.isDark(row, col + 2) && qrcode4.isDark(row, col + 3) && qrcode4.isDark(row, col + 4) && !qrcode4.isDark(row, col + 5) && qrcode4.isDark(row, col + 6)) {
                  lostPoint += 40;
                }
              }
            }
            for (var col = 0; col < moduleCount; col += 1) {
              for (var row = 0; row < moduleCount - 6; row += 1) {
                if (qrcode4.isDark(row, col) && !qrcode4.isDark(row + 1, col) && qrcode4.isDark(row + 2, col) && qrcode4.isDark(row + 3, col) && qrcode4.isDark(row + 4, col) && !qrcode4.isDark(row + 5, col) && qrcode4.isDark(row + 6, col)) {
                  lostPoint += 40;
                }
              }
            }
            var darkCount = 0;
            for (var col = 0; col < moduleCount; col += 1) {
              for (var row = 0; row < moduleCount; row += 1) {
                if (qrcode4.isDark(row, col)) {
                  darkCount += 1;
                }
              }
            }
            var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
            lostPoint += ratio * 10;
            return lostPoint;
          };
          return _this;
        })();
        var QRMath = (function() {
          var EXP_TABLE = new Array(256);
          var LOG_TABLE = new Array(256);
          for (var i = 0; i < 8; i += 1) {
            EXP_TABLE[i] = 1 << i;
          }
          for (var i = 8; i < 256; i += 1) {
            EXP_TABLE[i] = EXP_TABLE[i - 4] ^ EXP_TABLE[i - 5] ^ EXP_TABLE[i - 6] ^ EXP_TABLE[i - 8];
          }
          for (var i = 0; i < 255; i += 1) {
            LOG_TABLE[EXP_TABLE[i]] = i;
          }
          var _this = {};
          _this.glog = function(n) {
            if (n < 1) {
              throw "glog(" + n + ")";
            }
            return LOG_TABLE[n];
          };
          _this.gexp = function(n) {
            while (n < 0) {
              n += 255;
            }
            while (n >= 256) {
              n -= 255;
            }
            return EXP_TABLE[n];
          };
          return _this;
        })();
        function qrPolynomial(num, shift) {
          if (typeof num.length == "undefined") {
            throw num.length + "/" + shift;
          }
          var _num = (function() {
            var offset = 0;
            while (offset < num.length && num[offset] == 0) {
              offset += 1;
            }
            var _num2 = new Array(num.length - offset + shift);
            for (var i = 0; i < num.length - offset; i += 1) {
              _num2[i] = num[i + offset];
            }
            return _num2;
          })();
          var _this = {};
          _this.getAt = function(index) {
            return _num[index];
          };
          _this.getLength = function() {
            return _num.length;
          };
          _this.multiply = function(e) {
            var num2 = new Array(_this.getLength() + e.getLength() - 1);
            for (var i = 0; i < _this.getLength(); i += 1) {
              for (var j2 = 0; j2 < e.getLength(); j2 += 1) {
                num2[i + j2] ^= QRMath.gexp(QRMath.glog(_this.getAt(i)) + QRMath.glog(e.getAt(j2)));
              }
            }
            return qrPolynomial(num2, 0);
          };
          _this.mod = function(e) {
            if (_this.getLength() - e.getLength() < 0) {
              return _this;
            }
            var ratio = QRMath.glog(_this.getAt(0)) - QRMath.glog(e.getAt(0));
            var num2 = new Array(_this.getLength());
            for (var i = 0; i < _this.getLength(); i += 1) {
              num2[i] = _this.getAt(i);
            }
            for (var i = 0; i < e.getLength(); i += 1) {
              num2[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i)) + ratio);
            }
            return qrPolynomial(num2, 0).mod(e);
          };
          return _this;
        }
        ;
        var QRRSBlock = (function() {
          var RS_BLOCK_TABLE = [
            // L
            // M
            // Q
            // H
            // 1
            [1, 26, 19],
            [1, 26, 16],
            [1, 26, 13],
            [1, 26, 9],
            // 2
            [1, 44, 34],
            [1, 44, 28],
            [1, 44, 22],
            [1, 44, 16],
            // 3
            [1, 70, 55],
            [1, 70, 44],
            [2, 35, 17],
            [2, 35, 13],
            // 4
            [1, 100, 80],
            [2, 50, 32],
            [2, 50, 24],
            [4, 25, 9],
            // 5
            [1, 134, 108],
            [2, 67, 43],
            [2, 33, 15, 2, 34, 16],
            [2, 33, 11, 2, 34, 12],
            // 6
            [2, 86, 68],
            [4, 43, 27],
            [4, 43, 19],
            [4, 43, 15],
            // 7
            [2, 98, 78],
            [4, 49, 31],
            [2, 32, 14, 4, 33, 15],
            [4, 39, 13, 1, 40, 14],
            // 8
            [2, 121, 97],
            [2, 60, 38, 2, 61, 39],
            [4, 40, 18, 2, 41, 19],
            [4, 40, 14, 2, 41, 15],
            // 9
            [2, 146, 116],
            [3, 58, 36, 2, 59, 37],
            [4, 36, 16, 4, 37, 17],
            [4, 36, 12, 4, 37, 13],
            // 10
            [2, 86, 68, 2, 87, 69],
            [4, 69, 43, 1, 70, 44],
            [6, 43, 19, 2, 44, 20],
            [6, 43, 15, 2, 44, 16],
            // 11
            [4, 101, 81],
            [1, 80, 50, 4, 81, 51],
            [4, 50, 22, 4, 51, 23],
            [3, 36, 12, 8, 37, 13],
            // 12
            [2, 116, 92, 2, 117, 93],
            [6, 58, 36, 2, 59, 37],
            [4, 46, 20, 6, 47, 21],
            [7, 42, 14, 4, 43, 15],
            // 13
            [4, 133, 107],
            [8, 59, 37, 1, 60, 38],
            [8, 44, 20, 4, 45, 21],
            [12, 33, 11, 4, 34, 12],
            // 14
            [3, 145, 115, 1, 146, 116],
            [4, 64, 40, 5, 65, 41],
            [11, 36, 16, 5, 37, 17],
            [11, 36, 12, 5, 37, 13],
            // 15
            [5, 109, 87, 1, 110, 88],
            [5, 65, 41, 5, 66, 42],
            [5, 54, 24, 7, 55, 25],
            [11, 36, 12, 7, 37, 13],
            // 16
            [5, 122, 98, 1, 123, 99],
            [7, 73, 45, 3, 74, 46],
            [15, 43, 19, 2, 44, 20],
            [3, 45, 15, 13, 46, 16],
            // 17
            [1, 135, 107, 5, 136, 108],
            [10, 74, 46, 1, 75, 47],
            [1, 50, 22, 15, 51, 23],
            [2, 42, 14, 17, 43, 15],
            // 18
            [5, 150, 120, 1, 151, 121],
            [9, 69, 43, 4, 70, 44],
            [17, 50, 22, 1, 51, 23],
            [2, 42, 14, 19, 43, 15],
            // 19
            [3, 141, 113, 4, 142, 114],
            [3, 70, 44, 11, 71, 45],
            [17, 47, 21, 4, 48, 22],
            [9, 39, 13, 16, 40, 14],
            // 20
            [3, 135, 107, 5, 136, 108],
            [3, 67, 41, 13, 68, 42],
            [15, 54, 24, 5, 55, 25],
            [15, 43, 15, 10, 44, 16],
            // 21
            [4, 144, 116, 4, 145, 117],
            [17, 68, 42],
            [17, 50, 22, 6, 51, 23],
            [19, 46, 16, 6, 47, 17],
            // 22
            [2, 139, 111, 7, 140, 112],
            [17, 74, 46],
            [7, 54, 24, 16, 55, 25],
            [34, 37, 13],
            // 23
            [4, 151, 121, 5, 152, 122],
            [4, 75, 47, 14, 76, 48],
            [11, 54, 24, 14, 55, 25],
            [16, 45, 15, 14, 46, 16],
            // 24
            [6, 147, 117, 4, 148, 118],
            [6, 73, 45, 14, 74, 46],
            [11, 54, 24, 16, 55, 25],
            [30, 46, 16, 2, 47, 17],
            // 25
            [8, 132, 106, 4, 133, 107],
            [8, 75, 47, 13, 76, 48],
            [7, 54, 24, 22, 55, 25],
            [22, 45, 15, 13, 46, 16],
            // 26
            [10, 142, 114, 2, 143, 115],
            [19, 74, 46, 4, 75, 47],
            [28, 50, 22, 6, 51, 23],
            [33, 46, 16, 4, 47, 17],
            // 27
            [8, 152, 122, 4, 153, 123],
            [22, 73, 45, 3, 74, 46],
            [8, 53, 23, 26, 54, 24],
            [12, 45, 15, 28, 46, 16],
            // 28
            [3, 147, 117, 10, 148, 118],
            [3, 73, 45, 23, 74, 46],
            [4, 54, 24, 31, 55, 25],
            [11, 45, 15, 31, 46, 16],
            // 29
            [7, 146, 116, 7, 147, 117],
            [21, 73, 45, 7, 74, 46],
            [1, 53, 23, 37, 54, 24],
            [19, 45, 15, 26, 46, 16],
            // 30
            [5, 145, 115, 10, 146, 116],
            [19, 75, 47, 10, 76, 48],
            [15, 54, 24, 25, 55, 25],
            [23, 45, 15, 25, 46, 16],
            // 31
            [13, 145, 115, 3, 146, 116],
            [2, 74, 46, 29, 75, 47],
            [42, 54, 24, 1, 55, 25],
            [23, 45, 15, 28, 46, 16],
            // 32
            [17, 145, 115],
            [10, 74, 46, 23, 75, 47],
            [10, 54, 24, 35, 55, 25],
            [19, 45, 15, 35, 46, 16],
            // 33
            [17, 145, 115, 1, 146, 116],
            [14, 74, 46, 21, 75, 47],
            [29, 54, 24, 19, 55, 25],
            [11, 45, 15, 46, 46, 16],
            // 34
            [13, 145, 115, 6, 146, 116],
            [14, 74, 46, 23, 75, 47],
            [44, 54, 24, 7, 55, 25],
            [59, 46, 16, 1, 47, 17],
            // 35
            [12, 151, 121, 7, 152, 122],
            [12, 75, 47, 26, 76, 48],
            [39, 54, 24, 14, 55, 25],
            [22, 45, 15, 41, 46, 16],
            // 36
            [6, 151, 121, 14, 152, 122],
            [6, 75, 47, 34, 76, 48],
            [46, 54, 24, 10, 55, 25],
            [2, 45, 15, 64, 46, 16],
            // 37
            [17, 152, 122, 4, 153, 123],
            [29, 74, 46, 14, 75, 47],
            [49, 54, 24, 10, 55, 25],
            [24, 45, 15, 46, 46, 16],
            // 38
            [4, 152, 122, 18, 153, 123],
            [13, 74, 46, 32, 75, 47],
            [48, 54, 24, 14, 55, 25],
            [42, 45, 15, 32, 46, 16],
            // 39
            [20, 147, 117, 4, 148, 118],
            [40, 75, 47, 7, 76, 48],
            [43, 54, 24, 22, 55, 25],
            [10, 45, 15, 67, 46, 16],
            // 40
            [19, 148, 118, 6, 149, 119],
            [18, 75, 47, 31, 76, 48],
            [34, 54, 24, 34, 55, 25],
            [20, 45, 15, 61, 46, 16]
          ];
          var qrRSBlock = function(totalCount, dataCount) {
            var _this2 = {};
            _this2.totalCount = totalCount;
            _this2.dataCount = dataCount;
            return _this2;
          };
          var _this = {};
          var getRsBlockTable = function(typeNumber, errorCorrectionLevel) {
            switch (errorCorrectionLevel) {
              case QRErrorCorrectionLevel.L:
                return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
              case QRErrorCorrectionLevel.M:
                return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
              case QRErrorCorrectionLevel.Q:
                return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
              case QRErrorCorrectionLevel.H:
                return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
              default:
                return void 0;
            }
          };
          _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {
            var rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);
            if (typeof rsBlock == "undefined") {
              throw "bad rs block @ typeNumber:" + typeNumber + "/errorCorrectionLevel:" + errorCorrectionLevel;
            }
            var length = rsBlock.length / 3;
            var list = [];
            for (var i = 0; i < length; i += 1) {
              var count = rsBlock[i * 3 + 0];
              var totalCount = rsBlock[i * 3 + 1];
              var dataCount = rsBlock[i * 3 + 2];
              for (var j2 = 0; j2 < count; j2 += 1) {
                list.push(qrRSBlock(totalCount, dataCount));
              }
            }
            return list;
          };
          return _this;
        })();
        var qrBitBuffer = function() {
          var _buffer = [];
          var _length = 0;
          var _this = {};
          _this.getBuffer = function() {
            return _buffer;
          };
          _this.getAt = function(index) {
            var bufIndex = Math.floor(index / 8);
            return (_buffer[bufIndex] >>> 7 - index % 8 & 1) == 1;
          };
          _this.put = function(num, length) {
            for (var i = 0; i < length; i += 1) {
              _this.putBit((num >>> length - i - 1 & 1) == 1);
            }
          };
          _this.getLengthInBits = function() {
            return _length;
          };
          _this.putBit = function(bit) {
            var bufIndex = Math.floor(_length / 8);
            if (_buffer.length <= bufIndex) {
              _buffer.push(0);
            }
            if (bit) {
              _buffer[bufIndex] |= 128 >>> _length % 8;
            }
            _length += 1;
          };
          return _this;
        };
        var qrNumber = function(data) {
          var _mode = QRMode.MODE_NUMBER;
          var _data = data;
          var _this = {};
          _this.getMode = function() {
            return _mode;
          };
          _this.getLength = function(buffer) {
            return _data.length;
          };
          _this.write = function(buffer) {
            var data2 = _data;
            var i = 0;
            while (i + 2 < data2.length) {
              buffer.put(strToNum(data2.substring(i, i + 3)), 10);
              i += 3;
            }
            if (i < data2.length) {
              if (data2.length - i == 1) {
                buffer.put(strToNum(data2.substring(i, i + 1)), 4);
              } else if (data2.length - i == 2) {
                buffer.put(strToNum(data2.substring(i, i + 2)), 7);
              }
            }
          };
          var strToNum = function(s) {
            var num = 0;
            for (var i = 0; i < s.length; i += 1) {
              num = num * 10 + chatToNum(s.charAt(i));
            }
            return num;
          };
          var chatToNum = function(c) {
            if ("0" <= c && c <= "9") {
              return c.charCodeAt(0) - "0".charCodeAt(0);
            }
            throw "illegal char :" + c;
          };
          return _this;
        };
        var qrAlphaNum = function(data) {
          var _mode = QRMode.MODE_ALPHA_NUM;
          var _data = data;
          var _this = {};
          _this.getMode = function() {
            return _mode;
          };
          _this.getLength = function(buffer) {
            return _data.length;
          };
          _this.write = function(buffer) {
            var s = _data;
            var i = 0;
            while (i + 1 < s.length) {
              buffer.put(
                getCode(s.charAt(i)) * 45 + getCode(s.charAt(i + 1)),
                11
              );
              i += 2;
            }
            if (i < s.length) {
              buffer.put(getCode(s.charAt(i)), 6);
            }
          };
          var getCode = function(c) {
            if ("0" <= c && c <= "9") {
              return c.charCodeAt(0) - "0".charCodeAt(0);
            } else if ("A" <= c && c <= "Z") {
              return c.charCodeAt(0) - "A".charCodeAt(0) + 10;
            } else {
              switch (c) {
                case " ":
                  return 36;
                case "$":
                  return 37;
                case "%":
                  return 38;
                case "*":
                  return 39;
                case "+":
                  return 40;
                case "-":
                  return 41;
                case ".":
                  return 42;
                case "/":
                  return 43;
                case ":":
                  return 44;
                default:
                  throw "illegal char :" + c;
              }
            }
          };
          return _this;
        };
        var qr8BitByte = function(data) {
          var _mode = QRMode.MODE_8BIT_BYTE;
          var _data = data;
          var _bytes = qrcode3.stringToBytes(data);
          var _this = {};
          _this.getMode = function() {
            return _mode;
          };
          _this.getLength = function(buffer) {
            return _bytes.length;
          };
          _this.write = function(buffer) {
            for (var i = 0; i < _bytes.length; i += 1) {
              buffer.put(_bytes[i], 8);
            }
          };
          return _this;
        };
        var qrKanji = function(data) {
          var _mode = QRMode.MODE_KANJI;
          var _data = data;
          var stringToBytes = qrcode3.stringToBytesFuncs["SJIS"];
          if (!stringToBytes) {
            throw "sjis not supported.";
          }
          !(function(c, code) {
            var test = stringToBytes(c);
            if (test.length != 2 || (test[0] << 8 | test[1]) != code) {
              throw "sjis not supported.";
            }
          })("友", 38726);
          var _bytes = stringToBytes(data);
          var _this = {};
          _this.getMode = function() {
            return _mode;
          };
          _this.getLength = function(buffer) {
            return ~~(_bytes.length / 2);
          };
          _this.write = function(buffer) {
            var data2 = _bytes;
            var i = 0;
            while (i + 1 < data2.length) {
              var c = (255 & data2[i]) << 8 | 255 & data2[i + 1];
              if (33088 <= c && c <= 40956) {
                c -= 33088;
              } else if (57408 <= c && c <= 60351) {
                c -= 49472;
              } else {
                throw "illegal char at " + (i + 1) + "/" + c;
              }
              c = (c >>> 8 & 255) * 192 + (c & 255);
              buffer.put(c, 13);
              i += 2;
            }
            if (i < data2.length) {
              throw "illegal char at " + (i + 1);
            }
          };
          return _this;
        };
        var byteArrayOutputStream = function() {
          var _bytes = [];
          var _this = {};
          _this.writeByte = function(b) {
            _bytes.push(b & 255);
          };
          _this.writeShort = function(i) {
            _this.writeByte(i);
            _this.writeByte(i >>> 8);
          };
          _this.writeBytes = function(b, off, len) {
            off = off || 0;
            len = len || b.length;
            for (var i = 0; i < len; i += 1) {
              _this.writeByte(b[i + off]);
            }
          };
          _this.writeString = function(s) {
            for (var i = 0; i < s.length; i += 1) {
              _this.writeByte(s.charCodeAt(i));
            }
          };
          _this.toByteArray = function() {
            return _bytes;
          };
          _this.toString = function() {
            var s = "";
            s += "[";
            for (var i = 0; i < _bytes.length; i += 1) {
              if (i > 0) {
                s += ",";
              }
              s += _bytes[i];
            }
            s += "]";
            return s;
          };
          return _this;
        };
        var base64EncodeOutputStream = function() {
          var _buffer = 0;
          var _buflen = 0;
          var _length = 0;
          var _base64 = "";
          var _this = {};
          var writeEncoded = function(b) {
            _base64 += String.fromCharCode(encode(b & 63));
          };
          var encode = function(n) {
            if (n < 0) {
            } else if (n < 26) {
              return 65 + n;
            } else if (n < 52) {
              return 97 + (n - 26);
            } else if (n < 62) {
              return 48 + (n - 52);
            } else if (n == 62) {
              return 43;
            } else if (n == 63) {
              return 47;
            }
            throw "n:" + n;
          };
          _this.writeByte = function(n) {
            _buffer = _buffer << 8 | n & 255;
            _buflen += 8;
            _length += 1;
            while (_buflen >= 6) {
              writeEncoded(_buffer >>> _buflen - 6);
              _buflen -= 6;
            }
          };
          _this.flush = function() {
            if (_buflen > 0) {
              writeEncoded(_buffer << 6 - _buflen);
              _buffer = 0;
              _buflen = 0;
            }
            if (_length % 3 != 0) {
              var padlen = 3 - _length % 3;
              for (var i = 0; i < padlen; i += 1) {
                _base64 += "=";
              }
            }
          };
          _this.toString = function() {
            return _base64;
          };
          return _this;
        };
        var base64DecodeInputStream = function(str) {
          var _str = str;
          var _pos = 0;
          var _buffer = 0;
          var _buflen = 0;
          var _this = {};
          _this.read = function() {
            while (_buflen < 8) {
              if (_pos >= _str.length) {
                if (_buflen == 0) {
                  return -1;
                }
                throw "unexpected end of file./" + _buflen;
              }
              var c = _str.charAt(_pos);
              _pos += 1;
              if (c == "=") {
                _buflen = 0;
                return -1;
              } else if (c.match(/^\s$/)) {
                continue;
              }
              _buffer = _buffer << 6 | decode(c.charCodeAt(0));
              _buflen += 6;
            }
            var n = _buffer >>> _buflen - 8 & 255;
            _buflen -= 8;
            return n;
          };
          var decode = function(c) {
            if (65 <= c && c <= 90) {
              return c - 65;
            } else if (97 <= c && c <= 122) {
              return c - 97 + 26;
            } else if (48 <= c && c <= 57) {
              return c - 48 + 52;
            } else if (c == 43) {
              return 62;
            } else if (c == 47) {
              return 63;
            } else {
              throw "c:" + c;
            }
          };
          return _this;
        };
        var gifImage = function(width, height) {
          var _width = width;
          var _height = height;
          var _data = new Array(width * height);
          var _this = {};
          _this.setPixel = function(x2, y2, pixel) {
            _data[y2 * _width + x2] = pixel;
          };
          _this.write = function(out) {
            out.writeString("GIF87a");
            out.writeShort(_width);
            out.writeShort(_height);
            out.writeByte(128);
            out.writeByte(0);
            out.writeByte(0);
            out.writeByte(0);
            out.writeByte(0);
            out.writeByte(0);
            out.writeByte(255);
            out.writeByte(255);
            out.writeByte(255);
            out.writeString(",");
            out.writeShort(0);
            out.writeShort(0);
            out.writeShort(_width);
            out.writeShort(_height);
            out.writeByte(0);
            var lzwMinCodeSize = 2;
            var raster = getLZWRaster(lzwMinCodeSize);
            out.writeByte(lzwMinCodeSize);
            var offset = 0;
            while (raster.length - offset > 255) {
              out.writeByte(255);
              out.writeBytes(raster, offset, 255);
              offset += 255;
            }
            out.writeByte(raster.length - offset);
            out.writeBytes(raster, offset, raster.length - offset);
            out.writeByte(0);
            out.writeString(";");
          };
          var bitOutputStream = function(out) {
            var _out = out;
            var _bitLength = 0;
            var _bitBuffer = 0;
            var _this2 = {};
            _this2.write = function(data, length) {
              if (data >>> length != 0) {
                throw "length over";
              }
              while (_bitLength + length >= 8) {
                _out.writeByte(255 & (data << _bitLength | _bitBuffer));
                length -= 8 - _bitLength;
                data >>>= 8 - _bitLength;
                _bitBuffer = 0;
                _bitLength = 0;
              }
              _bitBuffer = data << _bitLength | _bitBuffer;
              _bitLength = _bitLength + length;
            };
            _this2.flush = function() {
              if (_bitLength > 0) {
                _out.writeByte(_bitBuffer);
              }
            };
            return _this2;
          };
          var getLZWRaster = function(lzwMinCodeSize) {
            var clearCode = 1 << lzwMinCodeSize;
            var endCode = (1 << lzwMinCodeSize) + 1;
            var bitLength = lzwMinCodeSize + 1;
            var table = lzwTable();
            for (var i = 0; i < clearCode; i += 1) {
              table.add(String.fromCharCode(i));
            }
            table.add(String.fromCharCode(clearCode));
            table.add(String.fromCharCode(endCode));
            var byteOut = byteArrayOutputStream();
            var bitOut = bitOutputStream(byteOut);
            bitOut.write(clearCode, bitLength);
            var dataIndex = 0;
            var s = String.fromCharCode(_data[dataIndex]);
            dataIndex += 1;
            while (dataIndex < _data.length) {
              var c = String.fromCharCode(_data[dataIndex]);
              dataIndex += 1;
              if (table.contains(s + c)) {
                s = s + c;
              } else {
                bitOut.write(table.indexOf(s), bitLength);
                if (table.size() < 4095) {
                  if (table.size() == 1 << bitLength) {
                    bitLength += 1;
                  }
                  table.add(s + c);
                }
                s = c;
              }
            }
            bitOut.write(table.indexOf(s), bitLength);
            bitOut.write(endCode, bitLength);
            bitOut.flush();
            return byteOut.toByteArray();
          };
          var lzwTable = function() {
            var _map = {};
            var _size = 0;
            var _this2 = {};
            _this2.add = function(key) {
              if (_this2.contains(key)) {
                throw "dup key:" + key;
              }
              _map[key] = _size;
              _size += 1;
            };
            _this2.size = function() {
              return _size;
            };
            _this2.indexOf = function(key) {
              return _map[key];
            };
            _this2.contains = function(key) {
              return typeof _map[key] != "undefined";
            };
            return _this2;
          };
          return _this;
        };
        var createDataURL = function(width, height, getPixel) {
          var gif = gifImage(width, height);
          for (var y2 = 0; y2 < height; y2 += 1) {
            for (var x2 = 0; x2 < width; x2 += 1) {
              gif.setPixel(x2, y2, getPixel(x2, y2));
            }
          }
          var b = byteArrayOutputStream();
          gif.write(b);
          var base64 = base64EncodeOutputStream();
          var bytes = b.toByteArray();
          for (var i = 0; i < bytes.length; i += 1) {
            base64.writeByte(bytes[i]);
          }
          base64.flush();
          return "data:image/gif;base64," + base64;
        };
        return qrcode3;
      })();
      !(function() {
        qrcode2.stringToBytesFuncs["UTF-8"] = function(s) {
          function toUTF8Array(str) {
            var utf8 = [];
            for (var i = 0; i < str.length; i++) {
              var charcode = str.charCodeAt(i);
              if (charcode < 128) utf8.push(charcode);
              else if (charcode < 2048) {
                utf8.push(
                  192 | charcode >> 6,
                  128 | charcode & 63
                );
              } else if (charcode < 55296 || charcode >= 57344) {
                utf8.push(
                  224 | charcode >> 12,
                  128 | charcode >> 6 & 63,
                  128 | charcode & 63
                );
              } else {
                i++;
                charcode = 65536 + ((charcode & 1023) << 10 | str.charCodeAt(i) & 1023);
                utf8.push(
                  240 | charcode >> 18,
                  128 | charcode >> 12 & 63,
                  128 | charcode >> 6 & 63,
                  128 | charcode & 63
                );
              }
            }
            return utf8;
          }
          return toUTF8Array(s);
        };
      })();
      (function(factory) {
        if (typeof define === "function" && define.amd) {
          define([], factory);
        } else if (typeof exports === "object") {
          module.exports = factory();
        }
      })(function() {
        return qrcode2;
      });
    }
  });

  // node_modules/lucide/dist/esm/defaultAttributes.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var defaultAttributes = {
    xmlns: "http://www.w3.org/2000/svg",
    width: 24,
    height: 24,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": 2,
    "stroke-linecap": "round",
    "stroke-linejoin": "round"
  };

  // node_modules/lucide/dist/esm/icons/arrow-down.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var ArrowDown = [
    "svg",
    defaultAttributes,
    [
      ["path", { d: "M12 5v14" }],
      ["path", { d: "m19 12-7 7-7-7" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/arrow-right.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var ArrowRight = [
    "svg",
    defaultAttributes,
    [
      ["path", { d: "M5 12h14" }],
      ["path", { d: "m12 5 7 7-7 7" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/arrow-up.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var ArrowUp = [
    "svg",
    defaultAttributes,
    [
      ["path", { d: "m5 12 7-7 7 7" }],
      ["path", { d: "M12 19V5" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/book-open.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var BookOpen = [
    "svg",
    defaultAttributes,
    [
      ["path", { d: "M12 7v14" }],
      [
        "path",
        {
          d: "M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"
        }
      ]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/bot.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var Bot = [
    "svg",
    defaultAttributes,
    [
      ["path", { d: "M12 8V4H8" }],
      ["rect", { width: "16", height: "12", x: "4", y: "8", rx: "2" }],
      ["path", { d: "M2 14h2" }],
      ["path", { d: "M20 14h2" }],
      ["path", { d: "M15 13v2" }],
      ["path", { d: "M9 13v2" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/check-check.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var CheckCheck = [
    "svg",
    defaultAttributes,
    [
      ["path", { d: "M18 6 7 17l-5-5" }],
      ["path", { d: "m22 10-7.5 7.5L13 16" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/check.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var Check = ["svg", defaultAttributes, [["path", { d: "M20 6 9 17l-5-5" }]]];

  // node_modules/lucide/dist/esm/icons/chevron-left.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var ChevronLeft = ["svg", defaultAttributes, [["path", { d: "m15 18-6-6 6-6" }]]];

  // node_modules/lucide/dist/esm/icons/chevron-right.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var ChevronRight = ["svg", defaultAttributes, [["path", { d: "m9 18 6-6-6-6" }]]];

  // node_modules/lucide/dist/esm/icons/circle-check.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var CircleCheck = [
    "svg",
    defaultAttributes,
    [
      ["circle", { cx: "12", cy: "12", r: "10" }],
      ["path", { d: "m9 12 2 2 4-4" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/circle-help.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var CircleHelp = [
    "svg",
    defaultAttributes,
    [
      ["circle", { cx: "12", cy: "12", r: "10" }],
      ["path", { d: "M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" }],
      ["path", { d: "M12 17h.01" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/circle-stop.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var CircleStop = [
    "svg",
    defaultAttributes,
    [
      ["circle", { cx: "12", cy: "12", r: "10" }],
      ["rect", { x: "9", y: "9", width: "6", height: "6", rx: "1" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/copy.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var Copy = [
    "svg",
    defaultAttributes,
    [
      ["rect", { width: "14", height: "14", x: "8", y: "8", rx: "2", ry: "2" }],
      ["path", { d: "M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/database.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var Database = [
    "svg",
    defaultAttributes,
    [
      ["ellipse", { cx: "12", cy: "5", rx: "9", ry: "3" }],
      ["path", { d: "M3 5V19A9 3 0 0 0 21 19V5" }],
      ["path", { d: "M3 12A9 3 0 0 0 21 12" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/download.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var Download = [
    "svg",
    defaultAttributes,
    [
      ["path", { d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" }],
      ["polyline", { points: "7 10 12 15 17 10" }],
      ["line", { x1: "12", x2: "12", y1: "15", y2: "3" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/eye-off.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var EyeOff = [
    "svg",
    defaultAttributes,
    [
      [
        "path",
        {
          d: "M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"
        }
      ],
      ["path", { d: "M14.084 14.158a3 3 0 0 1-4.242-4.242" }],
      [
        "path",
        {
          d: "M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"
        }
      ],
      ["path", { d: "m2 2 20 20" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/eye.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var Eye = [
    "svg",
    defaultAttributes,
    [
      [
        "path",
        {
          d: "M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"
        }
      ],
      ["circle", { cx: "12", cy: "12", r: "3" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/file-text.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var FileText = [
    "svg",
    defaultAttributes,
    [
      ["path", { d: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" }],
      ["path", { d: "M14 2v4a2 2 0 0 0 2 2h4" }],
      ["path", { d: "M10 9H8" }],
      ["path", { d: "M16 13H8" }],
      ["path", { d: "M16 17H8" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/folder-open.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var FolderOpen = [
    "svg",
    defaultAttributes,
    [
      [
        "path",
        {
          d: "m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"
        }
      ]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/image.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var Image = [
    "svg",
    defaultAttributes,
    [
      ["rect", { width: "18", height: "18", x: "3", y: "3", rx: "2", ry: "2" }],
      ["circle", { cx: "9", cy: "9", r: "2" }],
      ["path", { d: "m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/laptop.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var Laptop = [
    "svg",
    defaultAttributes,
    [
      [
        "path",
        {
          d: "M20 16V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9m16 0H4m16 0 1.28 2.55a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45L4 16"
        }
      ]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/lock-keyhole.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var LockKeyhole = [
    "svg",
    defaultAttributes,
    [
      ["circle", { cx: "12", cy: "16", r: "1" }],
      ["rect", { x: "3", y: "10", width: "18", height: "12", rx: "2" }],
      ["path", { d: "M7 10V7a5 5 0 0 1 10 0v3" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/message-circle.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var MessageCircle = [
    "svg",
    defaultAttributes,
    [["path", { d: "M7.9 20A9 9 0 1 0 4 16.1L2 22Z" }]]
  ];

  // node_modules/lucide/dist/esm/icons/messages-square.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var MessagesSquare = [
    "svg",
    defaultAttributes,
    [
      ["path", { d: "M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z" }],
      ["path", { d: "M18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/monitor.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var Monitor = [
    "svg",
    defaultAttributes,
    [
      ["rect", { width: "20", height: "14", x: "2", y: "3", rx: "2" }],
      ["line", { x1: "8", x2: "16", y1: "21", y2: "21" }],
      ["line", { x1: "12", x2: "12", y1: "17", y2: "21" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/moon.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var Moon = [
    "svg",
    defaultAttributes,
    [["path", { d: "M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" }]]
  ];

  // node_modules/lucide/dist/esm/icons/panel-right.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var PanelRight = [
    "svg",
    defaultAttributes,
    [
      ["rect", { width: "18", height: "18", x: "3", y: "3", rx: "2" }],
      ["path", { d: "M15 3v18" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/paperclip.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var Paperclip = [
    "svg",
    defaultAttributes,
    [
      ["path", { d: "M13.234 20.252 21 12.3" }],
      [
        "path",
        {
          d: "m16 6-8.414 8.586a2 2 0 0 0 0 2.828 2 2 0 0 0 2.828 0l8.414-8.586a4 4 0 0 0 0-5.656 4 4 0 0 0-5.656 0l-8.415 8.585a6 6 0 1 0 8.486 8.486"
        }
      ]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/pencil.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var Pencil = [
    "svg",
    defaultAttributes,
    [
      [
        "path",
        {
          d: "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"
        }
      ],
      ["path", { d: "m15 5 4 4" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/pin-off.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var PinOff = [
    "svg",
    defaultAttributes,
    [
      ["path", { d: "M12 17v5" }],
      ["path", { d: "M15 9.34V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H7.89" }],
      ["path", { d: "m2 2 20 20" }],
      ["path", { d: "M9 9v1.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h11" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/pin.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var Pin = [
    "svg",
    defaultAttributes,
    [
      ["path", { d: "M12 17v5" }],
      [
        "path",
        {
          d: "M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"
        }
      ]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/plug.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var Plug = [
    "svg",
    defaultAttributes,
    [
      ["path", { d: "M12 22v-5" }],
      ["path", { d: "M9 8V2" }],
      ["path", { d: "M15 8V2" }],
      ["path", { d: "M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/plus.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var Plus = [
    "svg",
    defaultAttributes,
    [
      ["path", { d: "M5 12h14" }],
      ["path", { d: "M12 5v14" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/refresh-cw.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var RefreshCw = [
    "svg",
    defaultAttributes,
    [
      ["path", { d: "M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" }],
      ["path", { d: "M21 3v5h-5" }],
      ["path", { d: "M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" }],
      ["path", { d: "M8 16H3v5" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/reply.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var Reply = [
    "svg",
    defaultAttributes,
    [
      ["polyline", { points: "9 17 4 12 9 7" }],
      ["path", { d: "M20 18v-2a4 4 0 0 0-4-4H4" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/search.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var Search = [
    "svg",
    defaultAttributes,
    [
      ["circle", { cx: "11", cy: "11", r: "8" }],
      ["path", { d: "m21 21-4.3-4.3" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/send-horizontal.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var SendHorizontal = [
    "svg",
    defaultAttributes,
    [
      [
        "path",
        {
          d: "M3.714 3.048a.498.498 0 0 0-.683.627l2.843 7.627a2 2 0 0 1 0 1.396l-2.842 7.627a.498.498 0 0 0 .682.627l18-8.5a.5.5 0 0 0 0-.904z"
        }
      ],
      ["path", { d: "M6 12h16" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/settings.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var Settings = [
    "svg",
    defaultAttributes,
    [
      [
        "path",
        {
          d: "M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"
        }
      ],
      ["circle", { cx: "12", cy: "12", r: "3" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/shield-check.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var ShieldCheck = [
    "svg",
    defaultAttributes,
    [
      [
        "path",
        {
          d: "M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"
        }
      ],
      ["path", { d: "m9 12 2 2 4-4" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/smartphone.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var Smartphone = [
    "svg",
    defaultAttributes,
    [
      ["rect", { width: "14", height: "20", x: "5", y: "2", rx: "2", ry: "2" }],
      ["path", { d: "M12 18h.01" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/square-pen.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var SquarePen = [
    "svg",
    defaultAttributes,
    [
      ["path", { d: "M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" }],
      [
        "path",
        {
          d: "M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z"
        }
      ]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/sun.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var Sun = [
    "svg",
    defaultAttributes,
    [
      ["circle", { cx: "12", cy: "12", r: "4" }],
      ["path", { d: "M12 2v2" }],
      ["path", { d: "M12 20v2" }],
      ["path", { d: "m4.93 4.93 1.41 1.41" }],
      ["path", { d: "m17.66 17.66 1.41 1.41" }],
      ["path", { d: "M2 12h2" }],
      ["path", { d: "M20 12h2" }],
      ["path", { d: "m6.34 17.66-1.41 1.41" }],
      ["path", { d: "m19.07 4.93-1.41 1.41" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/trash-2.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var Trash2 = [
    "svg",
    defaultAttributes,
    [
      ["path", { d: "M3 6h18" }],
      ["path", { d: "M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" }],
      ["path", { d: "M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" }],
      ["line", { x1: "10", x2: "10", y1: "11", y2: "17" }],
      ["line", { x1: "14", x2: "14", y1: "11", y2: "17" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/triangle-alert.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var TriangleAlert = [
    "svg",
    defaultAttributes,
    [
      ["path", { d: "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" }],
      ["path", { d: "M12 9v4" }],
      ["path", { d: "M12 17h.01" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/user-round.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var UserRound = [
    "svg",
    defaultAttributes,
    [
      ["circle", { cx: "12", cy: "8", r: "5" }],
      ["path", { d: "M20 21a8 8 0 0 0-16 0" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/users.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var Users = [
    "svg",
    defaultAttributes,
    [
      ["path", { d: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" }],
      ["circle", { cx: "9", cy: "7", r: "4" }],
      ["path", { d: "M22 21v-2a4 4 0 0 0-3-3.87" }],
      ["path", { d: "M16 3.13a4 4 0 0 1 0 7.75" }]
    ]
  ];

  // node_modules/lucide/dist/esm/icons/x.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */
  var X = [
    "svg",
    defaultAttributes,
    [
      ["path", { d: "M18 6 6 18" }],
      ["path", { d: "m6 6 12 12" }]
    ]
  ];

  // node_modules/lucide/dist/esm/lucide.js
  /**
   * @license lucide v0.468.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   */

  // ui/art.js
  var icons = {
    Search,
    MessagesSquare,
    Bot,
    CircleHelp,
    Moon,
    Sun,
    Settings,
    SquarePen,
    ChevronLeft,
    PanelRight,
    X,
    SendHorizontal,
    Pin,
    PinOff,
    Check,
    CheckCheck,
    Plus,
    Users,
    LockKeyhole,
    ArrowRight,
    RefreshCw,
    Copy,
    Reply,
    Download,
    StopCircle: CircleStop,
    MessageCircle,
    Monitor,
    FolderOpen,
    Database,
    Plug,
    EyeOff,
    Eye,
    TriangleAlert,
    Pencil,
    ChevronRight,
    UserRound,
    FileText,
    ArrowUp,
    ArrowDown,
    ShieldCheck,
    CircleCheck,
    BookOpen,
    Laptop,
    Smartphone,
    Trash2,
    Paperclip,
    Image
  };
  function icon(name, size2 = 19) {
    const children = icons[name][2].map(([tag, attrs]) => "<" + tag + " " + Object.entries(attrs).map(([k2, v]) => k2 + '="' + v + '"').join(" ") + "/>").join("");
    return `<svg aria-hidden="true" width="${size2}" height="${size2}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${children}</svg>`;
  }
  var image = (name, cls = "") => `<img class="${cls}" src="../ui/kit/${name}.png" alt="">`;
  var escape = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  var palette = {
    pickle: ["#ecfb97", "#9acb35", "#598c24"],
    muse: ["#ffbcdf", "#ea6bb0", "#a24fa7"],
    other: ["#ffdd91", "#efa443", "#c56721"],
    duet: ["#ffd9c7", "#dd8467", "#9c4c34"],
    dots: ["#d9dfe8", "#8692a6", "#454f61"],
    codex: ["#a8d9ff", "#458df7", "#2154bd"],
    claude: ["#ffd4ab", "#fa8a59", "#c44c30"],
    agy: ["#b3f8dc", "#31be95", "#148866"],
    gemini: ["#dfceff", "#a084f9", "#6242c8"],
    api: ["#ffe493", "#f7bc32", "#bc7425"]
  };
  function bot(code) {
    const [light, mid, dark] = palette[code] || palette.api;
    return `<span class="bot ${code}" style="--light:${light};--middle:${mid};--dark:${dark}" aria-hidden="true"><span class="antenna"></span><span class="ears"></span><span class="head"><span class="visor"><i></i><i></i><b></b></span></span></span>`;
  }
  function face(person2, size2 = "") {
    if (!person2) return "";
    return `<span class="face ${size2} avatar-${person2.code}">${person2.code === "park" ? image("park-2") : person2.code === "me" ? icon("UserRound", 20) : bot(person2.code)}</span>`;
  }
  function twins(a, b) {
    return `<span class="twins">${face(a)}${face(b)}</span>`;
  }
  function art() {
    return `<div class="art" aria-hidden="true">
     <span class="orbit left">${bot("codex")}</span>
     <span class="orbit right">${bot("claude")}</span>
     <i class="spark one"></i><i class="spark two"></i><i class="spark three"></i>
     ${image("park-7", "character")}
     ${image("icon-chat", "float-chat")}
  </div>`;
  }

  // node_modules/marked/lib/marked.esm.js
  function I() {
    return { async: false, breaks: false, extensions: null, gfm: true, hooks: null, pedantic: false, renderer: null, silent: false, tokenizer: null, walkTokens: null };
  }
  var y = I();
  function W(l3) {
    y = l3;
  }
  var A = { exec: () => null };
  function C(l3) {
    let e = [];
    return (t) => {
      let n = Math.max(0, Math.min(3, t - 1)), s = e[n];
      return s || (s = l3(n), e[n] = s), s;
    };
  }
  function h(l3, e = "") {
    let t = typeof l3 == "string" ? l3 : l3.source, n = { replace: (s, r) => {
      let o = typeof r == "string" ? r : r.source;
      return o = o.replace(x.caret, "$1"), t = t.replace(s, o), n;
    }, getRegex: () => new RegExp(t, e) };
    return n;
  }
  var _e = ((l3 = "") => {
    try {
      return !!new RegExp("(?<=1)(?<!1)" + l3);
    } catch {
      return false;
    }
  })();
  var x = { codeRemoveIndent: /^(?: {0,3}\t| {1,4})/gm, outputLinkReplace: /\\([\[\]])/g, indentCodeCompensation: /^(\s+)(?:```)/, beginningSpace: /^\s+/, endingHash: /#$/, startingSpaceChar: /^ /, endingSpaceChar: / $/, endingSpaceTabChar: /[ \t]$/, nonSpaceChar: /[^ ]/, newLineCharGlobal: /\n/g, tabCharGlobal: /\t/g, leadingSpaceTab: /^[ \t]+/, multipleSpaceGlobal: /\s+/g, blankLine: /^[ \t]*$/, doubleBlankLine: /\n[ \t]*\n[ \t]*$/, blockquoteStart: /^ {0,3}>/, blockquoteSetextReplace: /\n {0,3}((?:=+|-+) *)(?=\n|$)/g, blockquoteSetextReplace2: /^ {0,3}>[ \t]?/gm, listReplaceNesting: /^ {1,4}(?=( {4})*[^ ])/g, listIsTask: /^\[[ xX]\] +\S/, listReplaceTask: /^\[[ xX]\] +/, listTaskCheckbox: /\[[ xX]\]/, anyLine: /\n.*\n/, hrefBrackets: /^<(.*)>$/, tableDelimiter: /[:|]/, tableAlignChars: /^\||\| *$/g, tableRowBlankLine: /\n[ \t]*$/, tableAlignRight: /^ *-+: *$/, tableAlignCenter: /^ *:-+: *$/, tableAlignLeft: /^ *:-+ *$/, startATag: /^<a /i, endATag: /^<\/a>/i, startPreScriptTag: /^<(pre|code|kbd|script)(\s|>)/i, endPreScriptTag: /^<\/(pre|code|kbd|script)(\s|>)/i, startAngleBracket: /^</, endAngleBracket: />$/, pedanticHrefTitle: /^([^'"]*[^\s])\s+(['"])(.*)\2/, unicodeAlphaNumeric: /[\p{L}\p{N}]/u, numericCharacterReference: /&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));/g, escapeTest: /[&<>"']/, escapeReplace: /[&<>"']/g, escapeTestNoEncode: /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/, escapeReplaceNoEncode: /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g, caret: /(^|[^\[])\^/g, percentDecode: /%25/g, findPipe: /\|/g, splitPipe: / \|/, slashPipe: /\\\|/g, carriageReturn: /\r\n|\r/g, spaceLine: /^ +$/gm, notSpaceStart: /^\S*/, endingNewline: /\n$/, listItemRegex: (l3) => new RegExp(`^( {0,3}${l3})((?:[	 ][^\\n]*)?(?:\\n|$))`), nextBulletRegex: C((l3) => new RegExp(`^ {0,${l3}}(?:[*+-]|\\d{1,9}[.)])((?:[ 	][^\\n]*)?(?:\\n|$))`)), hrRegex: C((l3) => new RegExp(`^ {0,${l3}}((?:-[ 	]*){3,}|(?:_[ 	]*){3,}|(?:\\*[ 	]*){3,})(?:\\n+|$)`)), fencesBeginRegex: C((l3) => new RegExp(`^ {0,${l3}}(?:\`\`\`|~~~)`)), headingBeginRegex: C((l3) => new RegExp(`^ {0,${l3}}#`)), htmlBeginRegex: C((l3) => new RegExp(`^ {0,${l3}}(?:</?(?:${N})(?: +|$|/?>)|<(?:script|pre|style|textarea|!--))`, "i")), blockquoteBeginRegex: C((l3) => new RegExp(`^ {0,${l3}}>`)) };
  var $e = /^(?:[ \t]*(?:\n|$))+/;
  var Le = /^((?: {4}| {0,3}\t)[^\n]+(?:\n(?:[ \t]*(?:\n|$))*)?)+/;
  var ze = /^ {0,3}(`{3,}(?=[^`\n]*(?:\n|$))|~{3,})([^\n]*)(?:\n|$)(?:|([\s\S]*?)(?:\n|$))(?: {0,3}\1[~`]* *(?=\n|$)|$)/;
  var G = /^ {0,3}((?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/;
  var Ae = /^ {0,3}(#{1,6})(?=\s|$)(.*)(?:\n+|$)/;
  var J = / {0,3}(?:[*+-]|\d{1,9}[.)])/;
  var ce = /^(?!bull |blockCode|fences|blockquote|heading|html|table)((?:.|\n(?!\s*?\n|bull |fences|blockquote|heading|hr|html|table))+?)\n {0,3}(=+|-+) *(?:\n+|$)/;
  var he = h(ce).replace(/bull/g, J).replace(/blockCode/g, /(?: {4}| {0,3}\t)/).replace(/fences/g, / {0,3}(?:`{3,}|~{3,})/).replace(/blockquote/g, / {0,3}>/).replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/).replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/).replace(/html/g, / {0,3}<[^\n>]+>\n/).replace(/\|table/g, "").getRegex();
  var Ee = h(ce).replace(/bull/g, J).replace(/blockCode/g, /(?: {4}| {0,3}\t)/).replace(/fences/g, / {0,3}(?:`{3,}|~{3,})/).replace(/blockquote/g, / {0,3}>/).replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/).replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/).replace(/html/g, / {0,3}<[^\n>]+>\n/).replace(/table/g, / {0,3}\|?(?:[:\- ]*\|)+[\:\- ]*\n/).getRegex();
  var V = /^([^\n]+(?:\n(?!hr|heading|lheading|blockquote|fences|list|html|table|[ \t]+\n)[^\n]+)*)/;
  var Me = /^[^\n]+/;
  var Y = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\])+/;
  var Ie = h(/^ {0,3}\[(label)\]: *(?:\n[ \t]*)?([^<\s][^\s]*|<.*?>)(?:(?: +(?:\n[ \t]*)?| *\n[ \t]*)(title))? *(?:\n+|$)/).replace("label", Y).replace("title", /(?:"(?:\\"?|[^"\\])*"|'[^'\n]*(?:\n[^'\n]+)*\n?'|\([^()]*\))/).getRegex();
  var Ce = h(/^(bull)([ \t][^\n]*?)?(?:\n|$)/).replace(/bull/g, J).getRegex();
  var N = "address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|meta|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul";
  var ee = /<!--(?:-?>|[\s\S]*?(?:-->|$))/;
  var Be = h("^ {0,3}(?:<(script|pre|style|textarea)[\\s>][\\s\\S]*?(?:</\\1>[^\\n]*\\n*|$)|comment[^\\n]*(\\n+|$)|<\\?[\\s\\S]*?(?:\\?>[^\\n]*\\n*|$)|<![A-Z][\\s\\S]*?(?:>[^\\n]*\\n*|$)|<!\\[CDATA\\[[\\s\\S]*?(?:\\]\\]>[^\\n]*\\n*|$)|</?(tag)(?: +|\\n|/?>)[\\s\\S]*?(?:(?:\\n[ 	]*)+\\n|$)|<(?!script|pre|style|textarea)([a-z][a-z0-9-]*)(?:attribute)*? */?>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ 	]*)+\\n|$)|</(?!script|pre|style|textarea)[a-z][a-z0-9-]*\\s*>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ 	]*)+\\n|$))", "i").replace("comment", ee).replace("tag", N).replace("attribute", / +[a-zA-Z:_][\w.:-]*(?: *= *"[^"\n]*"| *= *'[^'\n]*'| *= *[^\s"'=<>`]+)?/).getRegex();
  var de = (l3) => h(V).replace("hr", G).replace("heading", " {0,3}#{1,6}(?:\\s|$)").replace("|lheading", "").replace("|table", "").replace("blockquote", " {0,3}>").replace("fences", " {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)").replace("list", l3).replace("html", "</?(?:tag)(?: +|\\n|/?>)|<(?:script|pre|style|textarea|!--)").replace("tag", N).getRegex();
  var De = de(/ {0,3}(?:[*+-]|1[.)])[ \t]+[^ \t\n]/);
  var qe = de(/ {0,3}(?:[*+-]|\d{1,9}[.)])(?:[ \t]|\n|$)/);
  var ve = h(/^( {0,3}> ?(paragraph|[^\n]*)(?:\n|$))+/).replace("paragraph", qe).getRegex();
  var te = { blockquote: ve, code: Le, def: Ie, fences: ze, heading: Ae, hr: G, html: Be, lheading: he, list: Ce, newline: $e, paragraph: De, table: A, text: Me };
  var le = h("^ *([^\\n ].*)\\n {0,3}((?:\\| *)?:?-+:? *(?:\\| *:?-+:? *)*(?:\\| *)?)(?:\\n((?:(?! *\\n|hr|heading|blockquote|code|fences|list|html).*(?:\\n|$))*)\\n*|$)").replace("hr", G).replace("heading", " {0,3}#{1,6}(?:\\s|$)").replace("blockquote", " {0,3}>").replace("code", "(?: {4}| {0,3}	)[^\\n]").replace("fences", " {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)").replace("list", " {0,3}(?:[*+-]|1[.)])[ \\t]").replace("html", "</?(?:tag)(?: +|\\n|/?>)|<(?:script|pre|style|textarea|!--)").replace("tag", N).getRegex();
  var Ze = { ...te, lheading: Ee, table: le, paragraph: h(V).replace("hr", G).replace("heading", " {0,3}#{1,6}(?:\\s|$)").replace("|lheading", "").replace("table", le).replace("blockquote", " {0,3}>").replace("fences", " {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)").replace("list", " {0,3}(?:[*+-]|1[.)])[ \\t]+[^ \\t\\n]").replace("html", "</?(?:tag)(?: +|\\n|/?>)|<(?:script|pre|style|textarea|!--)").replace("tag", N).getRegex() };
  var He = { ...te, html: h(`^ *(?:comment *(?:\\n|\\s*$)|<(tag)[\\s\\S]+?</\\1> *(?:\\n{2,}|\\s*$)|<tag(?:"[^"]*"|'[^']*'|\\s[^'"/>\\s]*)*?/?> *(?:\\n{2,}|\\s*$))`).replace("comment", ee).replace(/tag/g, "(?!(?:a|em|strong|small|s|cite|q|dfn|abbr|data|time|code|var|samp|kbd|sub|sup|i|b|u|mark|ruby|rt|rp|bdi|bdo|span|br|wbr|ins|del|img)\\b)\\w+(?!:|[^\\w\\s@]*@)\\b").getRegex(), def: /^ *\[([^\]]+)\]: *<?([^\s>]+)>?(?: +(["(][^\n]+[")]))? *(?:\n+|$)/, heading: /^(#{1,6})(.*)(?:\n+|$)/, fences: A, lheading: /^(.+?)\n {0,3}(=+|-+) *(?:\n+|$)/, paragraph: h(V).replace("hr", G).replace("heading", ` *#{1,6} *[^
]`).replace("lheading", he).replace("|table", "").replace("blockquote", " {0,3}>").replace("|fences", "").replace("|list", "").replace("|html", "").replace("|tag", "").getRegex() };
  var Ge = /^\\([!"#$%&'()*+,\-./:;<=>?@\[\]\\^_`{|}~])/;
  var Ne = /^(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/;
  var ke = /^( {2,}|\\)\n(?!\s*$)[ \t]*/;
  var Qe = /^(`+|[^`])(?:(?= {2,}\n)|[\s\S]*?(?:(?=[\\<!\[`*_]|\b_|$)|[^ ](?= {2,}\n)))/;
  var $ = /[\p{P}\p{S}]/u;
  var B = /[\s\p{P}\p{S}]/u;
  var Q = /[^\s\p{P}\p{S}]/u;
  var je = h(/^((?![*_])punctSpace)/, "u").replace(/punctSpace/g, B).getRegex();
  var Fe = /[\p{Pi}\p{Ps}"']/u;
  var ge = /(?!~)[\p{P}\p{S}]/u;
  var Ue = /(?!~)[\s\p{P}\p{S}]/u;
  var Ke = /(?:[^\s\p{P}\p{S}]|~)/u;
  var We = h(/link|precode-code|html/, "g").replace("link", /\[(?:[^\[\]`]|(?<a>`+)[^`]+\k<a>(?!`))*?\]\((?:\\[\s\S]|[^\\\(\)]|\((?:\\[\s\S]|[^\\\(\)])*\))*\)/).replace("precode-", _e ? "(?<!`)()" : "(^^|[^`])").replace("code", /(?<b>`+)[^`]+\k<b>(?!`)/).replace("html", /<(?! )[^<>]*?>/).getRegex();
  var fe = /^(?:\*+(?:((?!\*)punct)|([^\s*]))?)|^_+(?:((?!_)punct)|([^\s_]))?/;
  var Xe = h(fe, "u").replace(/punct/g, $).getRegex();
  var Je = h(fe, "u").replace(/punct/g, ge).getRegex();
  var Ve = /^(?:\*+(?:((?!\*)(?!openQuote)punct)|([^\s*]))?)|^_+(?:((?!_)(?!openQuote)punct)|([^\s_]))?/;
  var Ye = h(Ve, "u").replace(/openQuote/g, Fe).replace(/punct/g, $).getRegex();
  var me = "^[^_*]*?__[^_*]*?\\*[^_*]*?(?=__)|[^*]+(?=[^*])|(?!\\*)punct(\\*+)(?=[\\s]|$)|notPunctSpace(\\*+)(?!\\*)(?=punctSpace|$)|(?!\\*)punctSpace(\\*+)(?=notPunctSpace)|[\\s](\\*+)(?!\\*)(?=punct)|(?!\\*)punct(\\*+)(?!\\*)(?=punct)|notPunctSpace(\\*+)(?=notPunctSpace)";
  var et = h(me, "gu").replace(/notPunctSpace/g, Q).replace(/punctSpace/g, B).replace(/punct/g, $).getRegex();
  var tt = h(me, "gu").replace(/notPunctSpace/g, Ke).replace(/punctSpace/g, Ue).replace(/punct/g, ge).getRegex();
  var nt = "^[^_*]*?__[^_*]*?\\*[^_*]*?(?=__)|[^*]+(?=[^*])|(?!\\*)punct(\\*+)(?=[\\s]|$)|notPunctSpace(\\*+)(?!\\*)(?=punctSpace|$)|(?!\\*)[\\s](\\*+)(?=notPunctSpace)|[\\s](\\*+)(?!\\*)(?=punct)|(?!\\*)punct(\\*+)(?!\\*)(?=punct)|(?:(?!\\*)punct|notPunctSpace)(\\*+)(?!\\*)(?=notPunctSpace)";
  var rt = h(nt, "gu").replace(/notPunctSpace/g, Q).replace(/punctSpace/g, B).replace(/punct/g, $).getRegex();
  var st = h("^[^_*]*?\\*\\*[^_*]*?_[^_*]*?(?=\\*\\*)|[^_]+(?=[^_])|(?!_)punct(_+)(?=[\\s]|$)|notPunctSpace(_+)(?!_)(?=punctSpace|$)|(?!_)punctSpace(_+)(?=notPunctSpace)|[\\s](_+)(?!_)(?=punct)|(?!_)punct(_+)(?!_)(?=punct)", "gu").replace(/notPunctSpace/g, Q).replace(/punctSpace/g, B).replace(/punct/g, $).getRegex();
  var it = "^[^_*]*?\\*\\*[^_*]*?_[^_*]*?(?=\\*\\*)|[^_]+(?=[^_])|(?!_)punct(_+)(?=[\\s]|$)|notPunctSpace(_+)(?!_)(?=punctSpace|$)|(?!_)[\\s](_+)(?=notPunctSpace)|[\\s](_+)(?!_)(?=punct)|(?!_)punct(_+)(?!_)(?=punct)|(?:(?!_)punct|notPunctSpace)(_+)(?!_)(?=notPunctSpace)";
  var ot = h(it, "gu").replace(/notPunctSpace/g, Q).replace(/punctSpace/g, B).replace(/punct/g, $).getRegex();
  var at = h(/^~~?(?:((?!~)punct)|[^\s~])/, "u").replace(/punct/g, $).getRegex();
  var lt = "^[^~]+(?=[^~])|(?!~)punct(~~?)(?=[\\s]|$)|notPunctSpace(~~?)(?!~)(?=punctSpace|$)|(?!~)punctSpace(~~?)(?=notPunctSpace)|[\\s](~~?)(?!~)(?=punct)|(?!~)punct(~~?)(?!~)(?=punct)|notPunctSpace(~~?)(?=notPunctSpace)";
  var ut = h(lt, "gu").replace(/notPunctSpace/g, Q).replace(/punctSpace/g, B).replace(/punct/g, $).getRegex();
  var pt = h(/\\(punct)/, "gu").replace(/punct/g, $).getRegex();
  var ct = h(/^<(scheme:[^\s\x00-\x1f<>]*|email)>/).replace("scheme", /[a-zA-Z][a-zA-Z0-9+.-]{1,31}/).replace("email", /[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+(@)[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+(?![-_])/).getRegex();
  var ht = h(ee).replace("(?:-->|$)", "-->").getRegex();
  var dt = h("^comment|^</[a-zA-Z][a-zA-Z0-9-]*\\s*>|^<[a-zA-Z][a-zA-Z0-9-]*(?:attribute)*?\\s*/?>|^<\\?[\\s\\S]*?\\?>|^<![a-zA-Z]+\\s[\\s\\S]*?>|^<!\\[CDATA\\[[\\s\\S]*?\\]\\]>").replace("comment", ht).replace("attribute", /\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?/).getRegex();
  var xe = /\[(?:\\[\s\S]|[^\[\]\\])*\]/;
  var U = h(/(?:\[(?:brackets|\\[\s\S]|[^\[\]\\])*\]|\\[\s\S]|`+(?!`)[^`]*?`+(?!`)|``+(?=\])|[^\[\]\\`])*?/).replace("brackets", xe).getRegex();
  var kt = h(/^!?\[(label)\]\(\s*(href)(?:(?:[ \t]+(?:\n[ \t]*)?|\n[ \t]*)(title))?\s*\)/).replace("label", U).replace("href", /<(?:\\.|[^\n<>\\])+>|[^ \t\n\x00-\x1f]+|(?=\))/).replace("title", /"(?:\\"?|[^"\\])*"|'(?:\\'?|[^'\\])*'|\((?:\\\)?|[^)\\])*\)/).getRegex();
  var gt = h(/^!?\[(label)\]\[(ref)\]/).replace("label", U).replace("ref", Y).getRegex();
  var ft = h(/^!?\[(ref)\](?:\[\])?/).replace("ref", Y).getRegex();
  var ue = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\]){1,999}/;
  var mt = h(/(?:[^\[\]\\`]*(?:\[(?:brackets|\\[\s\S]|[^\[\]\\])*\]|\\[\s\S]|`+(?!`)[^`]*?`+(?!`)|``+(?=\]))){0,999}?[^\[\]\\`]*?/).replace("brackets", xe).getRegex();
  var xt = h("reflink|nolink(?!\\()", "g").replace("reflink", h(/^!?\[(label)\]\[(ref)\]/).replace("label", mt).replace("ref", ue).getRegex()).replace("nolink", h(/^!?\[(ref)\](?:\[\])?/).replace("ref", ue).getRegex()).getRegex();
  var pe = /[hH][tT][tT][pP][sS]?|[fF][tT][pP]/;
  var bt = /[A-Za-z0-9._+-]+@[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])/;
  var Rt = h(/(?:mailto:email|xmpp:email(?:\/[A-Za-z0-9@.]+)?)/).replace(/email/g, bt).getRegex();
  var ne = { _backpedal: A, anyPunctuation: pt, autolink: ct, blockSkip: We, br: ke, code: Ne, del: A, delLDelim: A, delRDelim: A, emStrongLDelim: Xe, emStrongRDelimAst: et, emStrongRDelimUnd: st, escape: Ge, link: kt, nolink: ft, punctuation: je, reflink: gt, reflinkSearch: xt, tag: dt, text: Qe, url: A };
  var Tt = { ...ne, emStrongLDelim: Ye, emStrongRDelimAst: rt, emStrongRDelimUnd: ot, link: h(/^!?\[(label)\]\((.*?)\)/).replace("label", U).getRegex(), reflink: h(/^!?\[(label)\]\s*\[([^\]]*)\]/).replace("label", U).getRegex() };
  var X2 = { ...ne, emStrongRDelimAst: tt, emStrongLDelim: Je, delLDelim: at, delRDelim: ut, url: h(/^emailProtocol|^((?:protocol):\/\/|www\.)(?:[a-zA-Z0-9\-]+\.?)+[^\s<]*|^email/).replace("emailProtocol", Rt).replace("protocol", pe).replace("email", /[A-Za-z0-9._+-]+(@)[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])/).getRegex(), _backpedal: /(?:[^?!.,:;*_'"~()&]+|\([^)]*\)|&(?![a-zA-Z0-9]+;$)|[?!.,:;*_'"~)]+(?!$))+/, del: /^(~~?)(?=[^\s~])((?:\\[\s\S]|[^\\])*?(?:\\[\s\S]|[^\s~\\]))\1(?=[^~]|$)/, text: h(/^(?:[^a-zA-Z0-9](?=emailProtocol)|(`+|~+|[^`~])(?:(?=[`~])|(?= {2,}\n)|(?=[a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-]+@)|[\s\S]*?(?:(?=[\\<!\[`*~_]|\b_|protocol:\/\/|www\.|$)|[^ ](?= {2,}\n)|[^a-zA-Z0-9](?=emailProtocol)|[^a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-](?=[a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-]+@))))/).replace("protocol", pe).replace(/emailProtocol/g, /(?:mailto|xmpp):/).getRegex() };
  var Ot = { ...X2, br: h(ke).replace("{2,}", "*").getRegex(), text: h(X2.text).replace("\\b_", "\\b_| {2,}\\n").replace(/\{2,\}/g, "*").getRegex() };
  var j = { normal: te, gfm: Ze, pedantic: He };
  var D = { normal: ne, gfm: X2, breaks: Ot, pedantic: Tt };
  var wt = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  var be = (l3) => wt[l3];
  function O(l3, e) {
    if (e) {
      if (x.escapeTest.test(l3)) return l3.replace(x.escapeReplace, be);
    } else if (x.escapeTestNoEncode.test(l3)) return l3.replace(x.escapeReplaceNoEncode, be);
    return l3;
  }
  function Re(l3) {
    return l3.replace(x.numericCharacterReference, (e, t, n) => {
      let s = t === void 0 ? Number.parseInt(n, 16) : Number.parseInt(t, 10);
      return s === 0 || s > 1114111 || s >= 55296 && s <= 57343 ? "�" : String.fromCodePoint(s);
    });
  }
  function re(l3) {
    try {
      l3 = encodeURI(l3).replace(x.percentDecode, "%");
    } catch {
      return null;
    }
    return l3;
  }
  function se(l3, e) {
    let t = l3.replace(x.findPipe, (r, o, i) => {
      let u = false, a = o;
      for (; --a >= 0 && i[a] === "\\"; ) u = !u;
      return u ? "|" : " |";
    }), n = t.split(x.splitPipe), s = 0;
    if (n[0].trim() || n.shift(), n.length > 0 && !n.at(-1)?.trim() && n.pop(), e) if (n.length > e) n.splice(e);
    else for (; n.length < e; ) n.push("");
    for (; s < n.length; s++) n[s] = n[s].trim().replace(x.slashPipe, "|");
    return n;
  }
  function L(l3, e, t) {
    let n = l3.length;
    if (n === 0) return "";
    let s = 0;
    for (; s < n; ) {
      let r = l3.charAt(n - s - 1);
      if (r === e && !t) s++;
      else if (r !== e && t) s++;
      else break;
    }
    return l3.slice(0, n - s);
  }
  function ie(l3) {
    let e = l3.split(`
`), t = e.length - 1;
    for (; t >= 0 && x.blankLine.test(e[t]); ) t--;
    return e.length - t <= 2 ? l3 : e.slice(0, t + 1).join(`
`);
  }
  function q(l3) {
    return l3.trim().toLowerCase().toUpperCase().toLowerCase();
  }
  function Te(l3, e) {
    if (l3.indexOf(e[1]) === -1) return -1;
    let t = 0;
    for (let n = 0; n < l3.length; n++) if (l3[n] === "\\") n++;
    else if (l3[n] === e[0]) t++;
    else if (l3[n] === e[1] && (t--, t < 0)) return n;
    return t > 0 ? -2 : -1;
  }
  function oe(l3, e = 0) {
    let t = e, n = "";
    for (let s of l3) if (s === "	") {
      let r = 4 - t % 4;
      n += " ".repeat(r), t += r;
    } else n += s, t++;
    return n;
  }
  function Oe(l3, e, t, n, s) {
    let r = e.href, o = e.title || null, i = l3[1].replace(s.other.outputLinkReplace, "$1"), u = l3[0].charAt(0) === "!";
    n.state.inLink = true;
    let a = n.state.linkEmitted, p = n.state.inRawBlock;
    n.state.linkEmitted = false;
    let c = n.inlineTokens(i), d = n.state.linkEmitted;
    if (n.state.linkEmitted = a, n.state.inLink = false, !u) {
      if (d) {
        n.state.inRawBlock = p;
        return;
      }
      n.state.linkEmitted = true;
    }
    return { type: u ? "image" : "link", raw: t, href: r, title: o, text: i, tokens: c };
  }
  function yt(l3, e, t) {
    let n = l3.match(t.other.indentCodeCompensation);
    if (n === null) return e;
    let s = n[1];
    return e.split(`
`).map((r) => {
      let o = r.match(t.other.beginningSpace);
      if (o === null) return r;
      let [i] = o;
      return r.slice(Math.min(i.length, s.length));
    }).join(`
`);
  }
  function we(l3, e, t, n) {
    if (!e.includes("<")) return false;
    for (let s = 0; s < e.length; s++) {
      if (e[s] === "\\") {
        s++;
        continue;
      }
      if (e[s] === "`") {
        let i = n.inline.code.exec(e.slice(s));
        if (i) {
          s += i[0].length - 1;
          continue;
        }
      }
      if (e[s] !== "<") continue;
      let r = l3.slice(t + s), o = n.inline.tag.exec(r) || n.inline.autolink.exec(r);
      if (o) {
        if (o[0].length > e.length - s) return true;
        s += o[0].length - 1;
      }
    }
    return false;
  }
  var P = class {
    options;
    rules;
    lexer;
    constructor(e) {
      this.options = e || y;
    }
    space(e) {
      let t = this.rules.block.newline.exec(e);
      if (t && t[0].length > 0) return { type: "space", raw: t[0] };
    }
    code(e) {
      let t = this.rules.block.code.exec(e);
      if (t) {
        let n = this.options.pedantic ? t[0] : ie(t[0]), s = n.replace(this.rules.other.codeRemoveIndent, "");
        return { type: "code", raw: n, codeBlockStyle: "indented", text: s };
      }
    }
    fences(e) {
      let t = this.rules.block.fences.exec(e);
      if (t) {
        let n = t[0], s = yt(n, t[3] || "", this.rules);
        return { type: "code", raw: n, lang: t[2] ? t[2].trim().replace(this.rules.inline.anyPunctuation, "$1") : t[2], text: s };
      }
    }
    heading(e) {
      let t = this.rules.block.heading.exec(e);
      if (t) {
        let n = t[2].trim();
        if (this.rules.other.endingHash.test(n)) {
          let s = L(n, "#");
          (this.options.pedantic || !s || this.rules.other.endingSpaceTabChar.test(s)) && (n = s.trim());
        }
        return { type: "heading", raw: L(t[0], `
`), depth: t[1].length, text: n, tokens: this.lexer.inline(n) };
      }
    }
    hr(e) {
      let t = this.rules.block.hr.exec(e);
      if (t) return { type: "hr", raw: L(t[0], `
`) };
    }
    blockquote(e) {
      let t = this.rules.block.blockquote.exec(e);
      if (t) {
        let n = L(t[0], `
`).split(`
`), s = "", r = "", o = [];
        for (; n.length > 0; ) {
          let i = false, u = [], a;
          for (a = 0; a < n.length; a++) if (this.rules.other.blockquoteStart.test(n[a])) u.push(n[a]), i = true;
          else if (!i) u.push(n[a]);
          else break;
          n = n.slice(a);
          let p = u.join(`
`), c = p.replace(this.rules.other.blockquoteSetextReplace, `
    $1`).replace(this.rules.other.blockquoteSetextReplace2, "");
          s = s ? `${s}
${p}` : p, r = r ? `${r}
${c}` : c;
          let d = this.lexer.state.top;
          if (this.lexer.state.top = true, this.lexer.blockTokens(c, o, true), this.lexer.state.top = d, n.length === 0) break;
          let m = o.at(-1);
          if (m?.type === "code") break;
          if (m?.type === "blockquote") {
            let b = m, g2 = n.join(`
`), w = b.raw + `
` + g2.replace(this.rules.other.blockquoteSetextReplace2, ""), f = this.blockquote(w);
            o[o.length - 1] = f;
            let M = w.substring(f.raw.length).replace(/^\n/, ""), v = M ? M.split(`
`).length : 0, Z = v ? n.slice(0, -v) : n;
            Z.length > 0 && (s = `${s}
${Z.join(`
`)}`), r = r.substring(0, r.length - b.text.length) + f.text;
            break;
          } else if (m?.type === "list") {
            let b = m, g2 = b.raw + `
` + n.join(`
`), w = this.list(g2);
            o[o.length - 1] = w, s = s.substring(0, s.length - m.raw.length) + w.raw, r = r.substring(0, r.length - b.raw.length) + w.raw, n = g2.substring(o.at(-1).raw.length).split(`
`);
            continue;
          }
        }
        return { type: "blockquote", raw: s, tokens: o, text: r };
      }
    }
    list(e) {
      let t = this.rules.block.list.exec(e);
      if (t) {
        let n = t[1].trim(), s = n.length > 1, r = { type: "list", raw: "", ordered: s, start: s ? +n.slice(0, -1) : "", loose: false, items: [] };
        n = s ? `\\d{1,9}\\${n.slice(-1)}` : `\\${n}`, this.options.pedantic && (n = s ? n : "[*+-]");
        let o = this.rules.other.listItemRegex(n), i = false;
        for (; e; ) {
          let a = false, p = "", c = "";
          if (!(t = o.exec(e)) || this.rules.block.hr.test(e)) break;
          p = t[0], e = e.substring(p.length);
          let d = t[2].split(`
`, 1)[0], m = t[1].length, b = this.options.pedantic ? oe(d, m) : d.replace(this.rules.other.leadingSpaceTab, (M) => oe(M, m)), g2 = e.split(`
`, 1)[0], w = !b.trim(), f = 0;
          if (this.options.pedantic ? (f = 2, c = b.trimStart()) : w ? f = m + 1 : (f = b.search(this.rules.other.nonSpaceChar), f = f > 4 ? 1 : f, c = b.slice(f), f += m), w && this.rules.other.blankLine.test(g2) && (p += g2 + `
`, e = e.substring(g2.length + 1), a = true), !a) {
            let M = this.rules.other.nextBulletRegex(f), v = this.rules.other.hrRegex(f), Z = this.rules.other.fencesBeginRegex(f), ae = this.rules.other.headingBeginRegex(f), ye = this.rules.other.htmlBeginRegex(f), Pe = this.rules.other.blockquoteBeginRegex(f);
            for (; e; ) {
              let K = e.split(`
`, 1)[0], H;
              if (g2 = K, this.options.pedantic ? (g2 = g2.replace(this.rules.other.listReplaceNesting, "  "), H = g2) : H = g2.replace(this.rules.other.leadingSpaceTab, (Se) => Se.replace(this.rules.other.tabCharGlobal, "    ")), Z.test(g2) || ae.test(g2) || ye.test(g2) || Pe.test(g2) || M.test(g2) || v.test(g2)) break;
              if (H.search(this.rules.other.nonSpaceChar) >= f || !g2.trim()) c += `
` + H.slice(f);
              else {
                if (w || b.replace(this.rules.other.tabCharGlobal, "    ").search(this.rules.other.nonSpaceChar) >= 4 || Z.test(b) || ae.test(b) || v.test(b)) break;
                c += `
` + g2;
              }
              w = !g2.trim(), p += K + `
`, e = e.substring(K.length + 1), b = H.slice(f);
            }
          }
          r.loose || (i ? r.loose = true : this.rules.other.doubleBlankLine.test(p) && (i = true)), r.items.push({ type: "list_item", raw: p, task: !!this.options.gfm && this.rules.other.listIsTask.test(c), loose: false, text: c, tokens: [] }), r.raw += p;
        }
        let u = r.items.at(-1);
        if (u) u.raw = u.raw.trimEnd(), u.text = u.text.trimEnd();
        else return;
        r.raw = r.raw.trimEnd();
        for (let a of r.items) if (this.lexer.state.top = false, a.tokens = this.lexer.blockTokens(a.text, []), !r.loose) {
          let p = a.tokens.filter((d) => d.type === "space"), c = p.length > 0 && p.some((d) => this.rules.other.anyLine.test(d.raw));
          r.loose = c;
        }
        for (let a of r.items) {
          let p = a.tokens[0];
          if (a.task && (p?.type === "text" || p?.type === "paragraph")) {
            a.text = a.text.replace(this.rules.other.listReplaceTask, ""), p.raw = p.raw.replace(this.rules.other.listReplaceTask, ""), p.text = p.text.replace(this.rules.other.listReplaceTask, "");
            for (let d = this.lexer.inlineQueue.length - 1; d >= 0; d--) if (this.rules.other.listIsTask.test(this.lexer.inlineQueue[d].src)) {
              this.lexer.inlineQueue[d].src = this.lexer.inlineQueue[d].src.replace(this.rules.other.listReplaceTask, "");
              break;
            }
            let c = this.rules.other.listTaskCheckbox.exec(a.raw);
            if (c) {
              let d = { type: "checkbox", raw: c[0] + " ", checked: c[0] !== "[ ]" };
              a.checked = d.checked, r.loose ? a.tokens[0] && ["paragraph", "text"].includes(a.tokens[0].type) && "tokens" in a.tokens[0] && a.tokens[0].tokens ? (a.tokens[0].raw = d.raw + a.tokens[0].raw, a.tokens[0].text = d.raw + a.tokens[0].text, a.tokens[0].tokens.unshift(d)) : a.tokens.unshift({ type: "paragraph", raw: d.raw, text: d.raw, tokens: [d] }) : a.tokens.unshift(d);
            }
          } else a.task && (a.task = false);
        }
        if (r.loose) for (let a of r.items) {
          a.loose = true;
          for (let p of a.tokens) p.type === "text" && (p.type = "paragraph");
        }
        return r;
      }
    }
    html(e) {
      let t = this.rules.block.html.exec(e);
      if (t) {
        let n = ie(t[0]);
        return { type: "html", block: true, raw: n, pre: t[1] === "pre" || t[1] === "script" || t[1] === "style", text: n };
      }
    }
    def(e) {
      let t = this.rules.block.def.exec(e);
      if (t) {
        let n = q(t[1]).replace(this.rules.other.multipleSpaceGlobal, " "), s = t[2] ? t[2].replace(this.rules.other.hrefBrackets, "$1").replace(this.rules.inline.anyPunctuation, "$1") : "", r = t[3] ? t[3].substring(1, t[3].length - 1).replace(this.rules.inline.anyPunctuation, "$1") : t[3];
        return { type: "def", tag: n, raw: L(t[0], `
`), href: s, title: r };
      }
    }
    table(e) {
      let t = this.rules.block.table.exec(e);
      if (!t || !this.rules.other.tableDelimiter.test(t[2])) return;
      let n = se(t[1]), s = t[2].replace(this.rules.other.tableAlignChars, "").split("|"), r = t[3]?.trim() ? t[3].replace(this.rules.other.tableRowBlankLine, "").split(`
`) : [], o = { type: "table", raw: L(t[0], `
`), header: [], align: [], rows: [] };
      if (n.length === s.length) {
        for (let i of s) this.rules.other.tableAlignRight.test(i) ? o.align.push("right") : this.rules.other.tableAlignCenter.test(i) ? o.align.push("center") : this.rules.other.tableAlignLeft.test(i) ? o.align.push("left") : o.align.push(null);
        for (let i = 0; i < n.length; i++) o.header.push({ text: n[i], tokens: this.lexer.inline(n[i]), header: true, align: o.align[i] });
        for (let i of r) o.rows.push(se(i, o.header.length).map((u, a) => ({ text: u, tokens: this.lexer.inline(u), header: false, align: o.align[a] })));
        return o;
      }
    }
    lheading(e) {
      let t = this.rules.block.lheading.exec(e);
      if (t) {
        let n = t[1].trim();
        return { type: "heading", raw: L(t[0], `
`), depth: t[2].charAt(0) === "=" ? 1 : 2, text: n, tokens: this.lexer.inline(n) };
      }
    }
    paragraph(e) {
      let t = this.rules.block.paragraph.exec(e);
      if (t) {
        let n = t[1].charAt(t[1].length - 1) === `
` ? t[1].slice(0, -1) : t[1];
        return { type: "paragraph", raw: t[0], text: n, tokens: this.lexer.inline(n) };
      }
    }
    text(e) {
      let t = this.rules.block.text.exec(e);
      if (t) return { type: "text", raw: t[0], text: t[0], tokens: this.lexer.inline(t[0]) };
    }
    escape(e) {
      let t = this.rules.inline.escape.exec(e);
      if (t) return { type: "escape", raw: t[0], text: t[1] };
    }
    tag(e) {
      let t = this.rules.inline.tag.exec(e);
      if (t) return !this.lexer.state.inLink && this.rules.other.startATag.test(t[0]) ? this.lexer.state.inLink = true : this.lexer.state.inLink && this.rules.other.endATag.test(t[0]) && (this.lexer.state.inLink = false), !this.lexer.state.inRawBlock && this.rules.other.startPreScriptTag.test(t[0]) ? this.lexer.state.inRawBlock = true : this.lexer.state.inRawBlock && this.rules.other.endPreScriptTag.test(t[0]) && (this.lexer.state.inRawBlock = false), { type: "html", raw: t[0], inLink: this.lexer.state.inLink, inRawBlock: this.lexer.state.inRawBlock, block: false, text: t[0] };
    }
    link(e) {
      let t = this.rules.inline.link.exec(e);
      if (t) {
        let n = t[0].charAt(0) === "!" ? 2 : 1;
        if (!this.options.pedantic && we(e, t[1], n, this.rules)) return;
        let s = t[2].trim();
        if (!this.options.pedantic && this.rules.other.startAngleBracket.test(s)) {
          if (!this.rules.other.endAngleBracket.test(s)) return;
          let i = L(s.slice(0, -1), "\\");
          if ((s.length - i.length) % 2 === 0) return;
        } else {
          let i = Te(t[2], "()");
          if (i === -2) return;
          if (i > -1) {
            let a = (t[0].indexOf("!") === 0 ? 5 : 4) + t[1].length + i;
            t[2] = t[2].substring(0, i), t[0] = t[0].substring(0, a).trim(), t[3] = "";
          }
        }
        let r = t[2], o = "";
        if (this.options.pedantic) {
          let i = this.rules.other.pedanticHrefTitle.exec(r);
          i && (r = i[1], o = i[3]);
        } else o = t[3] ? t[3].slice(1, -1) : "";
        return r = r.trim(), this.rules.other.startAngleBracket.test(r) && (this.options.pedantic && !this.rules.other.endAngleBracket.test(s) ? r = r.slice(1) : r = r.slice(1, -1)), Oe(t, { href: r && r.replace(this.rules.inline.anyPunctuation, "$1"), title: o && o.replace(this.rules.inline.anyPunctuation, "$1") }, t[0], this.lexer, this.rules);
      }
    }
    reflink(e, t) {
      let n;
      if ((n = this.rules.inline.reflink.exec(e)) || (n = this.rules.inline.nolink.exec(e))) {
        let s = n[0].charAt(0) === "!" ? 2 : 1;
        if (!this.options.pedantic && we(e, n[1], s, this.rules)) return;
        let r = (n[2] || n[1]).replace(this.rules.other.multipleSpaceGlobal, " "), o = t[q(r)];
        if (!o) {
          let i = n[0].charAt(0);
          return { type: "text", raw: i, text: i };
        }
        return Oe(n, o, n[0], this.lexer, this.rules);
      }
    }
    emStrong(e, t, n = "") {
      let s = this.rules.inline.emStrongLDelim.exec(e);
      if (!s || !s[1] && !s[2] && !s[3] && !s[4] || s[4] && n.match(this.rules.other.unicodeAlphaNumeric)) return;
      if (!(s[1] || s[3] || "") || !n || this.rules.inline.punctuation.exec(n)) {
        let o = [...s[0]].length - 1, i, u, a = o, p = 0, c = s[0][0], d = n === c, m = c === "*" ? this.rules.inline.emStrongRDelimAst : this.rules.inline.emStrongRDelimUnd;
        for (m.lastIndex = 0, t = t.slice(-1 * e.length + o); (s = m.exec(t)) !== null; ) {
          if (i = s[1] || s[2] || s[3] || s[4] || s[5] || s[6], !i) continue;
          if (u = [...i].length, s[3] || s[4]) {
            a += u;
            continue;
          } else if (s[5] || s[6]) {
            if (o % 3 && !((o + u) % 3)) {
              p += u;
              continue;
            }
            if (d) break;
          }
          if (a -= u, a > 0) continue;
          u = Math.min(u, u + a + p);
          let b = [...s[0]][0].length, g2 = e.slice(0, o + s.index + b + u);
          if (Math.min(o, u) % 2) {
            let f = g2.slice(1, -1);
            return { type: "em", raw: g2, text: f, tokens: this.lexer.inlineTokens(f) };
          }
          let w = g2.slice(2, -2);
          return { type: "strong", raw: g2, text: w, tokens: this.lexer.inlineTokens(w) };
        }
      }
    }
    codespan(e) {
      let t = this.rules.inline.code.exec(e);
      if (t) {
        let n = t[2].replace(this.rules.other.newLineCharGlobal, " "), s = this.rules.other.nonSpaceChar.test(n), r = this.rules.other.startingSpaceChar.test(n) && this.rules.other.endingSpaceChar.test(n);
        return s && r && (n = n.substring(1, n.length - 1)), { type: "codespan", raw: t[0], text: n };
      }
    }
    br(e) {
      let t = this.rules.inline.br.exec(e);
      if (t) return { type: "br", raw: t[0] };
    }
    del(e, t, n = "") {
      let s = this.rules.inline.delLDelim.exec(e);
      if (!s) return;
      if (!(s[1] || "") || !n || this.rules.inline.punctuation.exec(n)) {
        let o = [...s[0]].length - 1, i, u, a = o, p = this.rules.inline.delRDelim;
        for (p.lastIndex = 0, t = t.slice(-1 * e.length + o); (s = p.exec(t)) !== null; ) {
          if (i = s[1] || s[2] || s[3] || s[4] || s[5] || s[6], !i || (u = [...i].length, u !== o)) continue;
          if (s[3] || s[4]) {
            a += u;
            continue;
          }
          if (a -= u, a > 0) continue;
          u = Math.min(u, u + a);
          let c = [...s[0]][0].length, d = e.slice(0, o + s.index + c + u), m = d.slice(o, -o);
          return { type: "del", raw: d, text: m, tokens: this.lexer.inlineTokens(m) };
        }
      }
    }
    autolink(e) {
      let t = this.rules.inline.autolink.exec(e);
      if (t) {
        let n, s;
        return t[2] === "@" ? (n = t[1], s = "mailto:" + n) : (n = t[1], s = n), { type: "link", raw: t[0], text: n, href: s, autolink: true, tokens: [{ type: "text", raw: n, text: n }] };
      }
    }
    url(e) {
      let t;
      if (t = this.rules.inline.url.exec(e)) {
        let n, s;
        if (t[2] === "@") n = t[0], s = "mailto:" + n;
        else {
          let r;
          do
            r = t[0], t[0] = this.rules.inline._backpedal.exec(t[0])?.[0] ?? "";
          while (r !== t[0]);
          n = t[0], t[1] === "www." ? s = "http://" + t[0] : s = t[0];
        }
        return { type: "link", raw: t[0], text: n, href: s, autolink: true, tokens: [{ type: "text", raw: n, text: n }] };
      }
    }
    inlineText(e) {
      let t = this.rules.inline.text.exec(e);
      if (t) {
        let n = this.lexer.state.inRawBlock;
        return { type: "text", raw: t[0], text: n ? t[0] : Re(t[0]), escaped: n };
      }
    }
  };
  var R = class l {
    tokens;
    options;
    state;
    inlineQueue;
    tokenizer;
    constructor(e) {
      this.tokens = [], this.tokens.links = /* @__PURE__ */ Object.create(null), this.options = e || y, this.options.tokenizer = this.options.tokenizer || new P(), this.tokenizer = this.options.tokenizer, this.tokenizer.options = this.options, this.tokenizer.lexer = this, this.inlineQueue = [], this.state = { inLink: false, inRawBlock: false, linkEmitted: false, top: true };
      let t = { other: x, block: j.normal, inline: D.normal };
      this.options.pedantic ? (t.block = j.pedantic, t.inline = D.pedantic) : this.options.gfm && (t.block = j.gfm, this.options.breaks ? t.inline = D.breaks : t.inline = D.gfm), this.tokenizer.rules = t;
    }
    static get rules() {
      return { block: j, inline: D };
    }
    static lex(e, t) {
      return new l(t).lex(e);
    }
    static lexInline(e, t) {
      return new l(t).inlineTokens(e);
    }
    lex(e) {
      e = e.replace(x.carriageReturn, `
`), this.blockTokens(e, this.tokens);
      for (let t = 0; t < this.inlineQueue.length; t++) {
        let n = this.inlineQueue[t];
        this.inlineTokens(n.src, n.tokens);
      }
      return this.inlineQueue = [], this.tokens;
    }
    blockTokens(e, t = [], n = false) {
      this.tokenizer.lexer = this, this.options.pedantic && (e = e.replace(x.tabCharGlobal, "    ").replace(x.spaceLine, ""));
      let s = 1 / 0;
      for (; e; ) {
        if (e.length < s) s = e.length;
        else {
          this.infiniteLoopError(e.charCodeAt(0));
          break;
        }
        let r;
        if (this.options.extensions?.block?.some((i) => (r = i.call({ lexer: this }, e, t)) ? (e = e.substring(r.raw.length), t.push(r), true) : false)) continue;
        if (r = this.tokenizer.space(e)) {
          e = e.substring(r.raw.length);
          let i = t.at(-1);
          r.raw.length === 1 && i !== void 0 ? i.raw += `
` : t.push(r);
          continue;
        }
        if (r = this.tokenizer.code(e)) {
          e = e.substring(r.raw.length);
          let i = t.at(-1);
          i?.type === "paragraph" || i?.type === "text" ? (i.raw += (i.raw.endsWith(`
`) ? "" : `
`) + r.raw, i.text += `
` + r.text, this.inlineQueue.at(-1).src = i.text) : t.push(r);
          continue;
        }
        if (r = this.tokenizer.fences(e)) {
          e = e.substring(r.raw.length), t.push(r);
          continue;
        }
        if (r = this.tokenizer.heading(e)) {
          e = e.substring(r.raw.length), t.push(r);
          continue;
        }
        if (r = this.tokenizer.hr(e)) {
          e = e.substring(r.raw.length), t.push(r);
          continue;
        }
        if (r = this.tokenizer.blockquote(e)) {
          e = e.substring(r.raw.length), t.push(r);
          continue;
        }
        if (r = this.tokenizer.list(e)) {
          e = e.substring(r.raw.length), t.push(r);
          continue;
        }
        if (r = this.tokenizer.html(e)) {
          e = e.substring(r.raw.length), t.push(r);
          continue;
        }
        if (r = this.tokenizer.def(e)) {
          e = e.substring(r.raw.length);
          let i = t.at(-1);
          i?.type === "paragraph" || i?.type === "text" ? (i.raw += (i.raw.endsWith(`
`) ? "" : `
`) + r.raw, i.text += `
` + r.raw, this.inlineQueue.at(-1).src = i.text) : this.tokens.links[r.tag] || (this.tokens.links[r.tag] = { href: r.href, title: r.title }, t.push(r));
          continue;
        }
        if (r = this.tokenizer.table(e)) {
          e = e.substring(r.raw.length), t.push(r);
          continue;
        }
        if (r = this.tokenizer.lheading(e)) {
          e = e.substring(r.raw.length), t.push(r);
          continue;
        }
        let o = e;
        if (this.options.extensions?.startBlock) {
          let i = 1 / 0, u = e.slice(1), a;
          this.options.extensions.startBlock.forEach((p) => {
            a = p.call({ lexer: this }, u), typeof a == "number" && a >= 0 && (i = Math.min(i, a));
          }), i < 1 / 0 && i >= 0 && (o = e.substring(0, i + 1));
        }
        if (this.state.top && (r = this.tokenizer.paragraph(o))) {
          let i = t.at(-1);
          n && i?.type === "paragraph" ? (i.raw += (i.raw.endsWith(`
`) ? "" : `
`) + r.raw, i.text += `
` + r.text, this.inlineQueue.pop(), this.inlineQueue.at(-1).src = i.text) : t.push(r), n = o.length !== e.length, e = e.substring(r.raw.length);
          continue;
        }
        if (r = this.tokenizer.text(e)) {
          e = e.substring(r.raw.length);
          let i = t.at(-1);
          i?.type === "text" ? (i.raw += (i.raw.endsWith(`
`) ? "" : `
`) + r.raw, i.text += `
` + r.text, this.inlineQueue.pop(), this.inlineQueue.at(-1).src = i.text) : t.push(r);
          continue;
        }
        if (e) {
          this.infiniteLoopError(e.charCodeAt(0));
          break;
        }
      }
      return this.state.top = true, t;
    }
    inline(e, t = []) {
      return this.inlineQueue.push({ src: e, tokens: t }), t;
    }
    linkInText(e) {
      if (!e.includes("[")) return false;
      let t = this.tokenizer.rules.inline.link;
      for (let n of e.matchAll(this.tokenizer.rules.inline.blockSkip)) if (t.test(n[0]) && e.charAt(n.index - 1) !== "!") return true;
      for (let n of e.matchAll(this.tokenizer.rules.inline.reflinkSearch)) {
        let s = n[0], r = s.lastIndexOf("[");
        if (!(s.charAt(0) === "!" || !Object.hasOwn(this.tokens.links, q(s.slice(r + 1, -1)))) && !(r > 1 && this.linkInText(s.slice(1, r - 1)))) return true;
      }
      return false;
    }
    inlineTokens(e, t = []) {
      this.tokenizer.lexer = this;
      let n = e;
      if (this.tokens.links && e.includes("[")) {
        let i = this.tokenizer.rules.inline.reflinkSearch, u = (a) => {
          let p = a.lastIndexOf("[");
          if (!Object.hasOwn(this.tokens.links, q(a.slice(p + 1, -1)))) return a;
          if (p > 1 && a.charAt(0) !== "!") {
            let c = a.slice(1, p - 1);
            if (this.linkInText(c)) return "[" + c.replace(i, u) + "][" + "a".repeat(a.length - p - 2) + "]";
          }
          return "[" + "a".repeat(a.length - 2) + "]";
        };
        n = n.replace(i, u);
      }
      n = n.replace(this.tokenizer.rules.inline.anyPunctuation, (i) => "+".repeat(i.length)), n = n.replace(this.tokenizer.rules.inline.blockSkip, (i, u, a) => {
        let p = a ? a.length : 0;
        return i.slice(0, p) + "[" + "a".repeat(i.length - p - 2) + "]";
      }), n = this.options.hooks?.emStrongMask?.call({ lexer: this }, n) ?? n;
      let s = false, r = "", o = 1 / 0;
      for (; e; ) {
        if (e.length < o) o = e.length;
        else {
          this.infiniteLoopError(e.charCodeAt(0));
          break;
        }
        s || (r = ""), s = false;
        let i;
        if (this.options.extensions?.inline?.some((a) => (i = a.call({ lexer: this }, e, t)) ? (e = e.substring(i.raw.length), t.push(i), true) : false)) continue;
        if (i = this.tokenizer.escape(e)) {
          e = e.substring(i.raw.length), t.push(i);
          continue;
        }
        if (i = this.tokenizer.tag(e)) {
          e = e.substring(i.raw.length), t.push(i);
          continue;
        }
        if (i = this.tokenizer.link(e)) {
          e = e.substring(i.raw.length), t.push(i);
          continue;
        }
        if (i = this.tokenizer.reflink(e, this.tokens.links)) {
          e = e.substring(i.raw.length);
          let a = t.at(-1);
          i.type === "text" && a?.type === "text" ? (a.raw += i.raw, a.text += i.text) : t.push(i);
          continue;
        }
        if (i = this.tokenizer.emStrong(e, n, r)) {
          e = e.substring(i.raw.length), t.push(i);
          continue;
        }
        if (i = this.tokenizer.codespan(e)) {
          e = e.substring(i.raw.length), t.push(i);
          continue;
        }
        if (i = this.tokenizer.br(e)) {
          e = e.substring(i.raw.length), t.push(i);
          continue;
        }
        if (i = this.tokenizer.del(e, n, r)) {
          e = e.substring(i.raw.length), t.push(i);
          continue;
        }
        if (i = this.tokenizer.autolink(e)) {
          e = e.substring(i.raw.length), t.push(i);
          continue;
        }
        if (!this.state.inLink && (i = this.tokenizer.url(e))) {
          e = e.substring(i.raw.length), t.push(i);
          continue;
        }
        let u = e;
        if (this.options.extensions?.startInline) {
          let a = 1 / 0, p = e.slice(1), c;
          this.options.extensions.startInline.forEach((d) => {
            c = d.call({ lexer: this }, p), typeof c == "number" && c >= 0 && (a = Math.min(a, c));
          }), a < 1 / 0 && a >= 0 && (u = e.substring(0, a + 1));
        }
        if (i = this.tokenizer.inlineText(u)) {
          e = e.substring(i.raw.length), i.raw.slice(-1) !== "_" && (r = i.raw.slice(-1)), s = true;
          let a = t.at(-1);
          a?.type === "text" ? (a.raw += i.raw, a.text += i.text) : t.push(i);
          continue;
        }
        if (e) {
          this.infiniteLoopError(e.charCodeAt(0));
          break;
        }
      }
      return t;
    }
    infiniteLoopError(e) {
      let t = "Infinite loop on byte: " + e;
      if (this.options.silent) console.error(t);
      else throw new Error(t);
    }
  };
  var S = class {
    options;
    parser;
    constructor(e) {
      this.options = e || y;
    }
    space(e) {
      return "";
    }
    code({ text: e, lang: t, escaped: n }) {
      let s = (t || "").match(x.notSpaceStart)?.[0], r = e ? e.replace(x.endingNewline, "") + `
` : "";
      return s ? '<pre><code class="language-' + O(s) + '">' + (n ? r : O(r, true)) + `</code></pre>
` : "<pre><code>" + (n ? r : O(r, true)) + `</code></pre>
`;
    }
    blockquote({ tokens: e }) {
      return `<blockquote>
${this.parser.parse(e)}</blockquote>
`;
    }
    html({ text: e }) {
      return e;
    }
    def(e) {
      return "";
    }
    heading({ tokens: e, depth: t }) {
      return `<h${t}>${this.parser.parseInline(e)}</h${t}>
`;
    }
    hr(e) {
      return `<hr>
`;
    }
    list(e) {
      let t = e.ordered, n = e.start, s = "";
      for (let i = 0; i < e.items.length; i++) {
        let u = e.items[i];
        s += this.listitem(u);
      }
      let r = t ? "ol" : "ul", o = t && n !== 1 ? ' start="' + n + '"' : "";
      return "<" + r + o + `>
` + s + "</" + r + `>
`;
    }
    listitem(e) {
      return `<li>${this.parser.parse(e.tokens)}</li>
`;
    }
    checkbox({ checked: e }) {
      return "<input " + (e ? 'checked="" ' : "") + 'disabled="" type="checkbox"> ';
    }
    paragraph({ tokens: e }) {
      return `<p>${this.parser.parseInline(e)}</p>
`;
    }
    table(e) {
      let t = "", n = "";
      for (let r = 0; r < e.header.length; r++) n += this.tablecell(e.header[r]);
      t += this.tablerow({ text: n });
      let s = "";
      for (let r = 0; r < e.rows.length; r++) {
        let o = e.rows[r];
        n = "";
        for (let i = 0; i < o.length; i++) n += this.tablecell(o[i]);
        s += this.tablerow({ text: n });
      }
      return s && (s = `<tbody>${s}</tbody>`), `<table>
<thead>
` + t + `</thead>
` + s + `</table>
`;
    }
    tablerow({ text: e }) {
      return `<tr>
${e}</tr>
`;
    }
    tablecell(e) {
      let t = this.parser.parseInline(e.tokens), n = e.header ? "th" : "td";
      return (e.align ? `<${n} align="${e.align}">` : `<${n}>`) + t + `</${n}>
`;
    }
    strong({ tokens: e }) {
      return `<strong>${this.parser.parseInline(e)}</strong>`;
    }
    em({ tokens: e }) {
      return `<em>${this.parser.parseInline(e)}</em>`;
    }
    codespan({ text: e }) {
      return `<code>${O(e, true)}</code>`;
    }
    br(e) {
      return "<br>";
    }
    del({ tokens: e }) {
      return `<del>${this.parser.parseInline(e)}</del>`;
    }
    link({ href: e, title: t, text: n, tokens: s, autolink: r }) {
      let o = r ? O(n, true) : this.parser.parseInline(s), i = re(e);
      if (i === null) return o;
      e = O(i, r);
      let u = '<a href="' + e + '"';
      return t && (u += ' title="' + O(t) + '"'), u += ">" + o + "</a>", u;
    }
    image({ href: e, title: t, text: n, tokens: s }) {
      s && (n = this.parser.parseInline(s, this.parser.textRenderer));
      let r = re(e);
      if (r === null) return O(n);
      e = r;
      let o = `<img src="${O(e)}" alt="${O(n)}"`;
      return t && (o += ` title="${O(t)}"`), o += ">", o;
    }
    text(e) {
      return "tokens" in e && e.tokens ? this.parser.parseInline(e.tokens) : "escaped" in e && e.escaped ? e.text : O(e.text);
    }
  };
  var z = class {
    strong({ text: e }) {
      return e;
    }
    em({ text: e }) {
      return e;
    }
    codespan({ text: e }) {
      return e;
    }
    del({ text: e }) {
      return e;
    }
    html({ text: e }) {
      return e;
    }
    text({ text: e }) {
      return e;
    }
    link({ text: e }) {
      return "" + e;
    }
    image({ text: e }) {
      return "" + e;
    }
    br() {
      return "";
    }
    checkbox({ raw: e }) {
      return e;
    }
  };
  var T = class l2 {
    options;
    renderer;
    textRenderer;
    constructor(e) {
      this.options = e || y, this.options.renderer = this.options.renderer || new S(), this.renderer = this.options.renderer, this.renderer.options = this.options, this.renderer.parser = this, this.textRenderer = new z();
    }
    static parse(e, t) {
      return new l2(t).parse(e);
    }
    static parseInline(e, t) {
      return new l2(t).parseInline(e);
    }
    parse(e) {
      this.renderer.parser = this;
      let t = "";
      for (let n = 0; n < e.length; n++) {
        let s = e[n];
        if (this.options.extensions?.renderers?.[s.type]) {
          let o = s, i = this.options.extensions.renderers[o.type].call({ parser: this }, o);
          if (i !== false || !["space", "hr", "heading", "code", "table", "blockquote", "list", "checkbox", "html", "def", "paragraph", "text"].includes(o.type)) {
            t += i || "";
            continue;
          }
        }
        let r = s;
        switch (r.type) {
          case "space": {
            t += this.renderer.space(r);
            break;
          }
          case "hr": {
            t += this.renderer.hr(r);
            break;
          }
          case "heading": {
            t += this.renderer.heading(r);
            break;
          }
          case "code": {
            t += this.renderer.code(r);
            break;
          }
          case "table": {
            t += this.renderer.table(r);
            break;
          }
          case "blockquote": {
            t += this.renderer.blockquote(r);
            break;
          }
          case "list": {
            t += this.renderer.list(r);
            break;
          }
          case "checkbox": {
            t += this.renderer.checkbox(r);
            break;
          }
          case "html": {
            t += this.renderer.html(r);
            break;
          }
          case "def": {
            t += this.renderer.def(r);
            break;
          }
          case "paragraph": {
            t += this.renderer.paragraph(r);
            break;
          }
          case "text": {
            t += this.renderer.text(r);
            break;
          }
          default: {
            let o = 'Token with "' + r.type + '" type was not found.';
            if (this.options.silent) return console.error(o), "";
            throw new Error(o);
          }
        }
      }
      return t;
    }
    parseInline(e, t = this.renderer) {
      this.renderer.parser = this;
      let n = "";
      for (let s = 0; s < e.length; s++) {
        let r = e[s];
        if (this.options.extensions?.renderers?.[r.type]) {
          let i = this.options.extensions.renderers[r.type].call({ parser: this }, r);
          if (i !== false || !["escape", "html", "link", "image", "checkbox", "strong", "em", "codespan", "br", "del", "text"].includes(r.type)) {
            n += i || "";
            continue;
          }
        }
        let o = r;
        switch (o.type) {
          case "escape": {
            n += t.text(o);
            break;
          }
          case "html": {
            n += t.html(o);
            break;
          }
          case "link": {
            n += t.link(o);
            break;
          }
          case "image": {
            n += t.image(o);
            break;
          }
          case "checkbox": {
            n += t.checkbox(o);
            break;
          }
          case "strong": {
            n += t.strong(o);
            break;
          }
          case "em": {
            n += t.em(o);
            break;
          }
          case "codespan": {
            n += t.codespan(o);
            break;
          }
          case "br": {
            n += t.br(o);
            break;
          }
          case "del": {
            n += t.del(o);
            break;
          }
          case "text": {
            n += t.text(o);
            break;
          }
          default: {
            let i = 'Token with "' + o.type + '" type was not found.';
            if (this.options.silent) return console.error(i), "";
            throw new Error(i);
          }
        }
      }
      return n;
    }
  };
  var _ = class {
    options;
    block;
    constructor(e) {
      this.options = e || y;
    }
    static passThroughHooks = /* @__PURE__ */ new Set(["preprocess", "postprocess", "processAllTokens", "emStrongMask"]);
    static passThroughHooksRespectAsync = /* @__PURE__ */ new Set(["preprocess", "postprocess", "processAllTokens"]);
    preprocess(e) {
      return e;
    }
    postprocess(e) {
      return e;
    }
    processAllTokens(e) {
      return e;
    }
    emStrongMask(e) {
      return e;
    }
    provideLexer(e = this.block) {
      return e ? R.lex : R.lexInline;
    }
    provideParser(e = this.block) {
      return e ? T.parse : T.parseInline;
    }
  };
  var F = class {
    defaults = I();
    options = this.setOptions;
    parse = this.parseMarkdown(true);
    parseInline = this.parseMarkdown(false);
    Parser = T;
    Renderer = S;
    TextRenderer = z;
    Lexer = R;
    Tokenizer = P;
    Hooks = _;
    constructor(...e) {
      this.use(...e);
    }
    walkTokens(e, t) {
      let n = [];
      for (let s of e) switch (n = n.concat(t.call(this, s)), s.type) {
        case "table": {
          let r = s;
          for (let o of r.header) n = n.concat(this.walkTokens(o.tokens, t));
          for (let o of r.rows) for (let i of o) n = n.concat(this.walkTokens(i.tokens, t));
          break;
        }
        case "list": {
          let r = s;
          n = n.concat(this.walkTokens(r.items, t));
          break;
        }
        default: {
          let r = s;
          this.defaults.extensions?.childTokens?.[r.type] ? this.defaults.extensions.childTokens[r.type].forEach((o) => {
            let i = r[o].flat(1 / 0);
            n = n.concat(this.walkTokens(i, t));
          }) : r.tokens && (n = n.concat(this.walkTokens(r.tokens, t)));
        }
      }
      return n;
    }
    use(...e) {
      let t = this.defaults.extensions || { renderers: {}, childTokens: {} };
      return e.forEach((n) => {
        let s = { ...n };
        if (s.async = this.defaults.async || s.async || false, n.extensions && (n.extensions.forEach((r) => {
          if (!r.name) throw new Error("extension name required");
          if ("renderer" in r) {
            let o = t.renderers[r.name];
            o ? t.renderers[r.name] = function(...i) {
              let u = r.renderer.apply(this, i);
              return u === false && (u = o.apply(this, i)), u;
            } : t.renderers[r.name] = r.renderer;
          }
          if ("tokenizer" in r) {
            if (!r.level || r.level !== "block" && r.level !== "inline") throw new Error("extension level must be 'block' or 'inline'");
            let o = t[r.level];
            o ? o.unshift(r.tokenizer) : t[r.level] = [r.tokenizer], r.start && (r.level === "block" ? t.startBlock ? t.startBlock.push(r.start) : t.startBlock = [r.start] : r.level === "inline" && (t.startInline ? t.startInline.push(r.start) : t.startInline = [r.start]));
          }
          "childTokens" in r && r.childTokens && (t.childTokens[r.name] = r.childTokens);
        }), s.extensions = t), n.renderer) {
          let r = this.defaults.renderer || new S(this.defaults);
          for (let o in n.renderer) {
            if (!(o in r)) throw new Error(`renderer '${o}' does not exist`);
            if (["options", "parser"].includes(o)) continue;
            let i = o, u = n.renderer[i], a = r[i];
            r[i] = (...p) => {
              let c = u.apply(r, p);
              return c === false && (c = a.apply(r, p)), c || "";
            };
          }
          s.renderer = r;
        }
        if (n.tokenizer) {
          let r = this.defaults.tokenizer || new P(this.defaults);
          for (let o in n.tokenizer) {
            if (!(o in r)) throw new Error(`tokenizer '${o}' does not exist`);
            if (["options", "rules", "lexer"].includes(o)) continue;
            let i = o, u = n.tokenizer[i], a = r[i];
            r[i] = (...p) => {
              let c = u.apply(r, p);
              return c === false && (c = a.apply(r, p)), c;
            };
          }
          s.tokenizer = r;
        }
        if (n.hooks) {
          let r = this.defaults.hooks || new _();
          for (let o in n.hooks) {
            if (!(o in r)) throw new Error(`hook '${o}' does not exist`);
            if (["options", "block"].includes(o)) continue;
            let i = o, u = n.hooks[i], a = r[i];
            _.passThroughHooks.has(o) ? r[i] = (p) => {
              if (this.defaults.async && _.passThroughHooksRespectAsync.has(o)) return (async () => {
                let d = await u.call(r, p);
                return a.call(r, d);
              })();
              let c = u.call(r, p);
              return a.call(r, c);
            } : r[i] = (...p) => {
              if (this.defaults.async) return (async () => {
                let d = await u.apply(r, p);
                return d === false && (d = await a.apply(r, p)), d;
              })();
              let c = u.apply(r, p);
              return c === false && (c = a.apply(r, p)), c;
            };
          }
          s.hooks = r;
        }
        if (n.walkTokens) {
          let r = this.defaults.walkTokens, o = n.walkTokens;
          s.walkTokens = function(i) {
            let u = [];
            return u.push(o.call(this, i)), r && (u = u.concat(r.call(this, i))), u;
          };
        }
        this.defaults = { ...this.defaults, ...s };
      }), this;
    }
    setOptions(e) {
      return this.defaults = { ...this.defaults, ...e }, this;
    }
    lexer(e, t) {
      return R.lex(e, t ?? this.defaults);
    }
    parser(e, t) {
      return T.parse(e, t ?? this.defaults);
    }
    parseMarkdown(e) {
      return (n, s) => {
        let r = { ...s }, o = { ...this.defaults, ...r }, i = this.onError(!!o.silent, !!o.async);
        if (this.defaults.async === true && r.async === false) return i(new Error("marked(): The async option was set to true by an extension. Remove async: false from the parse options object to return a Promise."));
        if (typeof n > "u" || n === null) return i(new Error("marked(): input parameter is undefined or null"));
        if (typeof n != "string") return i(new Error("marked(): input parameter is of type " + Object.prototype.toString.call(n) + ", string expected"));
        if (o.hooks && (o.hooks.options = o, o.hooks.block = e), o.async) return (async () => {
          let u = o.hooks ? await o.hooks.preprocess(n) : n, p = await (o.hooks ? await o.hooks.provideLexer(e) : e ? R.lex : R.lexInline)(u, o), c = o.hooks ? await o.hooks.processAllTokens(p) : p;
          o.walkTokens && await Promise.all(this.walkTokens(c, o.walkTokens));
          let m = await (o.hooks ? await o.hooks.provideParser(e) : e ? T.parse : T.parseInline)(c, o);
          return o.hooks ? await o.hooks.postprocess(m) : m;
        })().catch(i);
        try {
          o.hooks && (n = o.hooks.preprocess(n));
          let a = (o.hooks ? o.hooks.provideLexer(e) : e ? R.lex : R.lexInline)(n, o);
          o.hooks && (a = o.hooks.processAllTokens(a)), o.walkTokens && this.walkTokens(a, o.walkTokens);
          let c = (o.hooks ? o.hooks.provideParser(e) : e ? T.parse : T.parseInline)(a, o);
          return o.hooks && (c = o.hooks.postprocess(c)), c;
        } catch (u) {
          return i(u);
        }
      };
    }
    onError(e, t) {
      return (n) => {
        if (n.message += `
Please report this to https://github.com/markedjs/marked.`, e) {
          let s = "<p>An error occurred:</p><pre>" + O(n.message + "", true) + "</pre>";
          return t ? Promise.resolve(s) : s;
        }
        if (t) return Promise.reject(n);
        throw n;
      };
    }
  };
  var E = new F();
  function k(l3, e) {
    return E.parse(l3, e);
  }
  k.options = k.setOptions = function(l3) {
    return E.setOptions(l3), k.defaults = E.defaults, W(k.defaults), k;
  };
  k.getDefaults = I;
  k.defaults = y;
  function Pt(...l3) {
    return E.use(...l3), k.defaults = E.defaults, W(k.defaults), k;
  }
  k.use = Pt;
  k.walkTokens = function(l3, e) {
    return E.walkTokens(l3, e);
  };
  k.parseInline = E.parseInline;
  k.Parser = T;
  k.parser = T.parse;
  k.Renderer = S;
  k.TextRenderer = z;
  k.Lexer = R;
  k.lexer = R.lex;
  k.Tokenizer = P;
  k.Hooks = _;
  k.parse = k;
  var gn = k.options;
  var fn = k.setOptions;
  var mn = k.walkTokens;
  var xn = k.parseInline;
  var Rn = T.parse;
  var Tn = R.lex;

  // node_modules/dompurify/dist/purify.es.mjs
  /*! @license DOMPurify 3.5.3 | (c) Cure53 and other contributors | Released under the Apache license 2.0 and Mozilla Public License 2.0 | github.com/cure53/DOMPurify/blob/3.5.3/LICENSE */
  function _OverloadYield(e, d) {
    this.v = e, this.k = d;
  }
  function _arrayLikeToArray(r, a) {
    (null == a || a > r.length) && (a = r.length);
    for (var e = 0, n = Array(a); e < a; e++) n[e] = r[e];
    return n;
  }
  function _iterableToArrayLimit(r, l3) {
    var t = null == r ? null : "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"];
    if (Array.isArray(r) && (null == t || t === ("undefined" != typeof Symbol && [][Symbol.iterator]) || t === []["@@iterator"])) return r;
    if (null != t) {
      var e, n, i, a, o = [], u = true, f = false;
      try {
        if (i = (t = t.call(r)).next, 0 === l3) {
          if (Object(t) !== t) return;
          u = false;
        } else for (; !(u = (e = i.call(t)).done) && (o.push(e.value), o.length !== l3); u = true) ;
      } catch (r2) {
        f = true, n = r2;
      } finally {
        try {
          if (!u && null != (a = t.return) && (a = a.call(t), Object(a) !== a)) return;
        } finally {
          if (f) throw n;
        }
      }
      return o;
    }
  }
  function _nonIterableRest() {
    throw new TypeError("Invalid attempt to destructure non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method.");
  }
  /*! regenerator-runtime -- Copyright (c) 2014-present, Facebook, Inc. -- license (MIT): https://github.com/babel/babel/blob/main/packages/babel-helpers/LICENSE */
  function _slicedToArray(r, e) {
    return _iterableToArrayLimit(r, e) || _unsupportedIterableToArray(r, e) || _nonIterableRest();
  }
  function _unsupportedIterableToArray(r, a) {
    if (r) {
      if ("string" == typeof r) return _arrayLikeToArray(r, a);
      var t = {}.toString.call(r).slice(8, -1);
      return "Object" === t && r.constructor && (t = r.constructor.name), "Map" === t || "Set" === t ? Array.from(r) : "Arguments" === t || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(t) ? _arrayLikeToArray(r, a) : void 0;
    }
  }
  function AsyncGenerator(e) {
    var t, n;
    function resume(t2, n2) {
      try {
        var r = e[t2](n2), o = r.value, u = o instanceof _OverloadYield;
        Promise.resolve(u ? o.v : o).then(function(n3) {
          if (u) {
            var i = "return" === t2 && o.k ? t2 : "next";
            if (!o.k || n3.done) return resume(i, n3);
            n3 = e[i](n3).value;
          }
          settle(!!r.done, n3);
        }, function(e2) {
          resume("throw", e2);
        });
      } catch (e2) {
        settle(2, e2);
      }
    }
    function settle(e2, r) {
      2 === e2 ? t.reject(r) : t.resolve({
        value: r,
        done: e2
      }), (t = t.next) ? resume(t.key, t.arg) : n = null;
    }
    this._invoke = function(e2, r) {
      return new Promise(function(o, u) {
        var i = {
          key: e2,
          arg: r,
          resolve: o,
          reject: u,
          next: null
        };
        n ? n = n.next = i : (t = n = i, resume(e2, r));
      });
    }, "function" != typeof e.return && (this.return = void 0);
  }
  AsyncGenerator.prototype["function" == typeof Symbol && Symbol.asyncIterator || "@@asyncIterator"] = function() {
    return this;
  }, AsyncGenerator.prototype.next = function(e) {
    return this._invoke("next", e);
  }, AsyncGenerator.prototype.throw = function(e) {
    return this._invoke("throw", e);
  }, AsyncGenerator.prototype.return = function(e) {
    return this._invoke("return", e);
  };
  var entries = Object.entries;
  var objectKeys = Object.keys;
  var setPrototypeOf = Object.setPrototypeOf;
  var getPrototypeOf = Object.getPrototypeOf;
  var getOwnPropertyDescriptor = Object.getOwnPropertyDescriptor;
  var freeze = Object.freeze;
  var seal = Object.seal;
  var create = Object.create;
  var apply = Reflect.apply;
  var construct = Reflect.construct;
  var NODE_TYPE = {
    element: 1,
    text: 3,
    processingInstruction: 7,
    comment: 8,
    document: 9,
    documentFragment: 11
  };
  var arrayForEach = unapply(Array.prototype.forEach);
  var arrayLastIndexOf = unapply(Array.prototype.lastIndexOf);
  var arrayPop = unapply(Array.prototype.pop);
  var arrayPush = unapply(Array.prototype.push);
  var arraySlice = unapply(Array.prototype.slice);
  var arraySplice = unapply(Array.prototype.splice);
  var arrayIsArray = Array.isArray;
  var setCreate = unconstruct(Set);
  var setAdd = unapply(Set.prototype.add);
  var setHas = unapply(Set.prototype.has);
  var setDelete = unapply(Set.prototype.delete);
  var mapCreate = unconstruct(Map);
  var mapGet = unapply(Map.prototype.get);
  var mapSet = unapply(Map.prototype.set);
  var stringToLowerCase = unapply(String.prototype.toLowerCase);
  var stringToString = unapply(String.prototype.toString);
  var stringMatch = unapply(String.prototype.match);
  var stringReplace = unapply(String.prototype.replace);
  var stringIndexOf = unapply(String.prototype.indexOf);
  var stringTrim = unapply(String.prototype.trim);
  var numberToString = unapply(Number.prototype.toString);
  var booleanToString = unapply(Boolean.prototype.toString);
  var bigintToString = typeof BigInt === "undefined" ? null : unapply(BigInt.prototype.toString);
  var symbolToString = typeof Symbol === "undefined" ? null : unapply(Symbol.prototype.toString);
  var objectHasOwnProperty = unapply(Object.prototype.hasOwnProperty);
  var objectToString = unapply(Object.prototype.toString);
  var regExpTestRaw = RegExp.prototype.test;
  var regExpTest = function regExpTest2(regExp, value) {
    if (regExp instanceof RegExp) regExp.lastIndex = 0;
    return apply(regExpTestRaw, regExp, [value]);
  };
  var typeErrorCreate = unconstruct(TypeError);
  function unapply(func) {
    return function(thisArg) {
      for (var _len = arguments.length, args = new Array(_len > 1 ? _len - 1 : 0), _key = 1; _key < _len; _key++) args[_key - 1] = arguments[_key];
      return apply(func, thisArg, args);
    };
  }
  function unconstruct(Func) {
    return function() {
      for (var _len2 = arguments.length, args = new Array(_len2), _key2 = 0; _key2 < _len2; _key2++) args[_key2] = arguments[_key2];
      return construct(Func, args);
    };
  }
  function addToSet(set, array) {
    let transformCaseFunc = arguments.length > 2 && arguments[2] !== void 0 ? arguments[2] : stringToLowerCase;
    setPrototypeOf(set, null);
    if (!arrayIsArray(array)) return set;
    let l3 = array.length;
    while (l3--) {
      const element = array[l3];
      set[typeof element === "string" ? transformCaseFunc(element) : element] = true;
    }
    return set;
  }
  function cleanArray(array) {
    const copy = [];
    for (let index = 0; index < array.length; index++) copy[index] = objectHasOwnProperty(array, index) ? array[index] : null;
    return copy;
  }
  function clone(object) {
    const newObject = create(null);
    for (const _ref of entries(object)) {
      var _ref2 = _slicedToArray(_ref, 2);
      const property = _ref2[0];
      const value = _ref2[1];
      if (arrayIsArray(value)) newObject[property] = cleanArray(value);
      else if (value && typeof value === "object" && value.constructor === Object) newObject[property] = clone(value);
      else newObject[property] = value;
    }
    return newObject;
  }
  function cloneSet(set) {
    const newSet = create(null);
    const keys = objectKeys(set);
    let l3 = keys.length;
    while (l3--) newSet[keys[l3]] = set[keys[l3]];
    return newSet;
  }
  function stringifyValue(value) {
    switch (typeof value) {
      case "string":
        return value;
      case "number":
        return numberToString(value);
      case "boolean":
        return booleanToString(value);
      case "bigint":
        return bigintToString ? bigintToString(value) : "0";
      case "symbol":
        return symbolToString ? symbolToString(value) : "Symbol()";
      case "undefined":
        return objectToString(value);
      case "function":
      case "object": {
        if (value === null) return objectToString(value);
        const valueAsRecord = value;
        const valueToString = lookupGetter(valueAsRecord, "toString");
        if (typeof valueToString === "function") {
          const stringified = valueToString(valueAsRecord);
          return typeof stringified === "string" ? stringified : objectToString(stringified);
        }
        return objectToString(value);
      }
      default:
        return objectToString(value);
    }
  }
  function lookupGetter(object, prop) {
    while (object !== null) {
      const desc = getOwnPropertyDescriptor(object, prop);
      if (desc) {
        if (desc.get) return unapply(desc.get);
        if (typeof desc.value === "function") return unapply(desc.value);
      }
      object = getPrototypeOf(object);
    }
    function fallbackValue() {
      return null;
    }
    return fallbackValue;
  }
  function lookupAccessor(object, prop) {
    while (object !== null) {
      const desc = getOwnPropertyDescriptor(object, prop);
      if (desc) return desc.get ? unapply(desc.get) : null;
      object = getPrototypeOf(object);
    }
    return null;
  }
  function isRegex(value) {
    if (!value) return false;
    try {
      regExpTest(value, "");
      return true;
    } catch (_unused) {
      return false;
    }
  }
  var html$1 = freeze([
    "a",
    "abbr",
    "acronym",
    "address",
    "area",
    "article",
    "aside",
    "audio",
    "b",
    "bdi",
    "bdo",
    "big",
    "blink",
    "blockquote",
    "body",
    "br",
    "button",
    "canvas",
    "caption",
    "center",
    "cite",
    "code",
    "col",
    "colgroup",
    "content",
    "data",
    "datalist",
    "dd",
    "decorator",
    "del",
    "details",
    "dfn",
    "dialog",
    "dir",
    "div",
    "dl",
    "dt",
    "element",
    "em",
    "fieldset",
    "figcaption",
    "figure",
    "font",
    "footer",
    "form",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "head",
    "header",
    "hgroup",
    "hr",
    "html",
    "i",
    "img",
    "input",
    "ins",
    "kbd",
    "label",
    "legend",
    "li",
    "main",
    "map",
    "mark",
    "marquee",
    "menu",
    "menuitem",
    "meter",
    "nav",
    "nobr",
    "ol",
    "optgroup",
    "option",
    "output",
    "p",
    "picture",
    "pre",
    "progress",
    "q",
    "rp",
    "rt",
    "ruby",
    "s",
    "samp",
    "search",
    "section",
    "select",
    "shadow",
    "slot",
    "small",
    "source",
    "spacer",
    "span",
    "strike",
    "strong",
    "style",
    "sub",
    "summary",
    "sup",
    "table",
    "tbody",
    "td",
    "template",
    "textarea",
    "tfoot",
    "th",
    "thead",
    "time",
    "tr",
    "track",
    "tt",
    "u",
    "ul",
    "var",
    "video",
    "wbr"
  ]);
  var svg$1 = freeze([
    "svg",
    "a",
    "altglyph",
    "altglyphdef",
    "altglyphitem",
    "animatecolor",
    "animatemotion",
    "animatetransform",
    "circle",
    "clippath",
    "defs",
    "desc",
    "ellipse",
    "filter",
    "font",
    "g",
    "glyph",
    "glyphref",
    "hkern",
    "image",
    "line",
    "lineargradient",
    "marker",
    "mask",
    "metadata",
    "mpath",
    "path",
    "pattern",
    "polygon",
    "polyline",
    "radialgradient",
    "rect",
    "stop",
    "style",
    "switch",
    "symbol",
    "text",
    "textpath",
    "title",
    "tref",
    "tspan",
    "view",
    "vkern"
  ]);
  var svgFilters = freeze([
    "feBlend",
    "feColorMatrix",
    "feComponentTransfer",
    "feComposite",
    "feConvolveMatrix",
    "feDiffuseLighting",
    "feDisplacementMap",
    "feDistantLight",
    "feDropShadow",
    "feFlood",
    "feFuncA",
    "feFuncB",
    "feFuncG",
    "feFuncR",
    "feGaussianBlur",
    "feImage",
    "feMerge",
    "feMergeNode",
    "feMorphology",
    "feOffset",
    "fePointLight",
    "feSpecularLighting",
    "feSpotLight",
    "feTile",
    "feTurbulence"
  ]);
  var svgDisallowed = freeze([
    "animate",
    "color-profile",
    "cursor",
    "discard",
    "font-face",
    "font-face-format",
    "font-face-name",
    "font-face-src",
    "font-face-uri",
    "foreignobject",
    "hatch",
    "hatchpath",
    "mesh",
    "meshgradient",
    "meshpatch",
    "meshrow",
    "missing-glyph",
    "script",
    "set",
    "solidcolor",
    "unknown",
    "use"
  ]);
  var mathMl$1 = freeze([
    "math",
    "menclose",
    "merror",
    "mfenced",
    "mfrac",
    "mglyph",
    "mi",
    "mlabeledtr",
    "mmultiscripts",
    "mn",
    "mo",
    "mover",
    "mpadded",
    "mphantom",
    "mroot",
    "mrow",
    "ms",
    "mspace",
    "msqrt",
    "mstyle",
    "msub",
    "msup",
    "msubsup",
    "mtable",
    "mtd",
    "mtext",
    "mtr",
    "munder",
    "munderover",
    "mprescripts"
  ]);
  var mathMlDisallowed = freeze([
    "maction",
    "maligngroup",
    "malignmark",
    "mlongdiv",
    "mscarries",
    "mscarry",
    "msgroup",
    "mstack",
    "msline",
    "msrow",
    "semantics",
    "annotation",
    "annotation-xml",
    "none"
  ]);
  var text = freeze(["#text"]);
  var html = freeze([
    "accept",
    "action",
    "align",
    "alt",
    "autocapitalize",
    "autocomplete",
    "autopictureinpicture",
    "autoplay",
    "background",
    "bgcolor",
    "border",
    "capture",
    "cellpadding",
    "cellspacing",
    "checked",
    "cite",
    "class",
    "clear",
    "color",
    "cols",
    "colspan",
    "command",
    "commandfor",
    "controls",
    "controlslist",
    "coords",
    "crossorigin",
    "datetime",
    "decoding",
    "default",
    "dir",
    "disabled",
    "disablepictureinpicture",
    "disableremoteplayback",
    "download",
    "draggable",
    "enctype",
    "enterkeyhint",
    "exportparts",
    "face",
    "for",
    "headers",
    "height",
    "hidden",
    "high",
    "href",
    "hreflang",
    "id",
    "inert",
    "inputmode",
    "integrity",
    "ismap",
    "kind",
    "label",
    "lang",
    "list",
    "loading",
    "loop",
    "low",
    "max",
    "maxlength",
    "media",
    "method",
    "min",
    "minlength",
    "multiple",
    "muted",
    "name",
    "nonce",
    "noshade",
    "novalidate",
    "nowrap",
    "open",
    "optimum",
    "part",
    "pattern",
    "placeholder",
    "playsinline",
    "popover",
    "popovertarget",
    "popovertargetaction",
    "poster",
    "preload",
    "pubdate",
    "radiogroup",
    "readonly",
    "rel",
    "required",
    "rev",
    "reversed",
    "role",
    "rows",
    "rowspan",
    "spellcheck",
    "scope",
    "selected",
    "shape",
    "size",
    "sizes",
    "slot",
    "span",
    "srclang",
    "start",
    "src",
    "srcset",
    "step",
    "style",
    "summary",
    "tabindex",
    "title",
    "translate",
    "type",
    "usemap",
    "valign",
    "value",
    "width",
    "wrap",
    "xmlns"
  ]);
  var svg = freeze([
    "accent-height",
    "accumulate",
    "additive",
    "alignment-baseline",
    "amplitude",
    "ascent",
    "attributename",
    "attributetype",
    "azimuth",
    "basefrequency",
    "baseline-shift",
    "begin",
    "bias",
    "by",
    "class",
    "clip",
    "clippathunits",
    "clip-path",
    "clip-rule",
    "color",
    "color-interpolation",
    "color-interpolation-filters",
    "color-profile",
    "color-rendering",
    "cx",
    "cy",
    "d",
    "dx",
    "dy",
    "diffuseconstant",
    "direction",
    "display",
    "divisor",
    "dominant-baseline",
    "dur",
    "edgemode",
    "elevation",
    "end",
    "exponent",
    "fill",
    "fill-opacity",
    "fill-rule",
    "filter",
    "filterunits",
    "flood-color",
    "flood-opacity",
    "font-family",
    "font-size",
    "font-size-adjust",
    "font-stretch",
    "font-style",
    "font-variant",
    "font-weight",
    "fx",
    "fy",
    "g1",
    "g2",
    "glyph-name",
    "glyphref",
    "gradientunits",
    "gradienttransform",
    "height",
    "href",
    "id",
    "image-rendering",
    "in",
    "in2",
    "intercept",
    "k",
    "k1",
    "k2",
    "k3",
    "k4",
    "kerning",
    "keypoints",
    "keysplines",
    "keytimes",
    "lang",
    "lengthadjust",
    "letter-spacing",
    "kernelmatrix",
    "kernelunitlength",
    "lighting-color",
    "local",
    "marker-end",
    "marker-mid",
    "marker-start",
    "markerheight",
    "markerunits",
    "markerwidth",
    "maskcontentunits",
    "maskunits",
    "max",
    "mask",
    "mask-type",
    "media",
    "method",
    "mode",
    "min",
    "name",
    "numoctaves",
    "offset",
    "operator",
    "opacity",
    "order",
    "orient",
    "orientation",
    "origin",
    "overflow",
    "paint-order",
    "path",
    "pathlength",
    "patterncontentunits",
    "patterntransform",
    "patternunits",
    "pointer-events",
    "points",
    "preservealpha",
    "preserveaspectratio",
    "primitiveunits",
    "r",
    "rx",
    "ry",
    "radius",
    "refx",
    "refy",
    "repeatcount",
    "repeatdur",
    "restart",
    "result",
    "rotate",
    "scale",
    "seed",
    "shape-rendering",
    "slope",
    "specularconstant",
    "specularexponent",
    "spreadmethod",
    "startoffset",
    "stddeviation",
    "stitchtiles",
    "stop-color",
    "stop-opacity",
    "stroke-dasharray",
    "stroke-dashoffset",
    "stroke-linecap",
    "stroke-linejoin",
    "stroke-miterlimit",
    "stroke-opacity",
    "stroke",
    "stroke-width",
    "style",
    "surfacescale",
    "systemlanguage",
    "tabindex",
    "tablevalues",
    "targetx",
    "targety",
    "transform",
    "transform-origin",
    "text-anchor",
    "text-decoration",
    "text-orientation",
    "text-rendering",
    "textlength",
    "type",
    "u1",
    "u2",
    "unicode",
    "values",
    "vector-effect",
    "viewbox",
    "visibility",
    "version",
    "vert-adv-y",
    "vert-origin-x",
    "vert-origin-y",
    "width",
    "word-spacing",
    "wrap",
    "writing-mode",
    "xchannelselector",
    "ychannelselector",
    "x",
    "x1",
    "x2",
    "xmlns",
    "y",
    "y1",
    "y2",
    "z",
    "zoomandpan"
  ]);
  var mathMl = freeze([
    "accent",
    "accentunder",
    "align",
    "bevelled",
    "close",
    "columnalign",
    "columnlines",
    "columnspacing",
    "columnspan",
    "denomalign",
    "depth",
    "dir",
    "display",
    "displaystyle",
    "encoding",
    "fence",
    "frame",
    "height",
    "href",
    "id",
    "largeop",
    "length",
    "linethickness",
    "lquote",
    "lspace",
    "mathbackground",
    "mathcolor",
    "mathsize",
    "mathvariant",
    "maxsize",
    "minsize",
    "movablelimits",
    "notation",
    "numalign",
    "open",
    "rowalign",
    "rowlines",
    "rowspacing",
    "rowspan",
    "rspace",
    "rquote",
    "scriptlevel",
    "scriptminsize",
    "scriptsizemultiplier",
    "selection",
    "separator",
    "separators",
    "stretchy",
    "subscriptshift",
    "supscriptshift",
    "symmetric",
    "voffset",
    "width",
    "xmlns"
  ]);
  var xml = freeze([
    "xlink:href",
    "xml:id",
    "xlink:title",
    "xml:space",
    "xmlns:xlink"
  ]);
  var MUSTACHE_EXPR = seal(/{{[\w\W]*|^[\w\W]*}}/g);
  var ERB_EXPR = seal(/<%[\w\W]*|^[\w\W]*%>/g);
  var TMPLIT_EXPR = seal(/\${[\w\W]*/g);
  var TMPL_MARKER = seal(/{{|}}|\${|<%|%>/);
  var TMPL_MARKER_TRAILING = seal(/[{}%$<]+$/g);
  var NON_WHITESPACE = seal(/[^\t\n\f\r ]/);
  var NUL = seal(/\u0000/g);
  var DATA_ATTR = seal(/^data-[\-\w.\u00B7-\uFFFF]+$/);
  var ARIA_ATTR = seal(/^aria-[\-\w]+$/);
  var IS_ALLOWED_URI = seal(/^(?:(?:(?:f|ht)tps?|mailto|tel|callto|sms|cid|xmpp|matrix):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i);
  var IS_SCRIPT_OR_DATA = seal(/^(?:\w+script|data):/i);
  var ATTR_WHITESPACE = seal(/[\u0000-\u0020\u00A0\u1680\u180E\u2000-\u2029\u205F\u3000]/g);
  var DOCTYPE_NAME = seal(/^html$/i);
  var CUSTOM_ELEMENT = seal(/^[a-z][.\w]*(-[.\w]+)+$/i);
  var ELEMENT_MARKUP_PROBE = seal(/<[/\w!]/g);
  var COMMENT_MARKUP_PROBE = seal(/<[/\w]/g);
  var COMMENT_UNSAFE = seal(/<[/\w]|^-?>|--!?>|<!-$/g);
  var FALLBACK_TAG_CLOSE = seal(/<\/no(script|embed|frames)/i);
  var SELF_CLOSING_TAG = seal(/\/>/i);
  var ATTR_VALUE_BREAKOUT = seal(/((--!?|])>)|<\/(style|script|title|xmp|textarea|noscript|iframe|noembed|noframes)/i);
  var LEADING_WHITESPACE = seal(/^[\r\n\t ]+/);
  var TMPL_NAME_CHARS = seal(/[{}$%<]/);
  function createInPlaceSanitizer(env) {
    const getAttributes = env.getAttributes, getAttributeNode = env.getAttributeNode, getChildNodes = env.getChildNodes, getLastChild = env.getLastChild, getPreviousSibling = env.getPreviousSibling, getParentNode = env.getParentNode, getShadowRoot = env.getShadowRoot, removeChild = env.removeChild, MutationObserver = env.MutationObserver, readNodeType = env.readNodeType, readNodeName = env.readNodeName, isDocumentFragment = env.isDocumentFragment, stripAttributeNode = env.stripAttributeNode, isPatchLinkageAttribute = env.isPatchLinkageAttribute, transformCase = env.transformCase, isAllowedAttribute = env.isAllowedAttribute, isSafeForXml = env.isSafeForXml, getRemoved = env.getRemoved, createNodeIterator = env.createNodeIterator, sanitizeNode = env.sanitizeNode, runShadowNodeHooks = env.runShadowNodeHooks;
    let visitedNodes = null;
    let returnCounts = null;
    const saveTracking = function saveTracking2() {
      return {
        visitedNodes,
        returnCounts
      };
    };
    const startTracking = function startTracking2() {
      visitedNodes = setCreate();
      returnCounts = mapCreate();
    };
    const restoreTracking = function restoreTracking2(saved) {
      visitedNodes = saved.visitedNodes;
      returnCounts = saved.returnCounts;
    };
    const walkTree = function walkTree2(root, visit) {
      let intoShadow = arguments.length > 2 && arguments[2] !== void 0 ? arguments[2] : false;
      const stack = [root];
      while (stack.length > 0) {
        const node = stack.pop();
        if (visit(node) === false) continue;
        if (intoShadow && readNodeType(node) === NODE_TYPE.element) {
          const shadowRoot = getShadowRoot(node);
          if (isDocumentFragment(shadowRoot)) stack.push(shadowRoot);
        }
        let child = getLastChild(node);
        while (child) {
          stack.push(child);
          child = getPreviousSibling(child);
        }
      }
    };
    const stripAttributes = function stripAttributes2(element, keepAllowed) {
      const attributes = getAttributes(element);
      if (!attributes) return;
      for (let i = attributes.length - 1; i >= 0; --i) {
        const attribute = attributes[i];
        const name = attribute && attribute.name;
        if (typeof name === "string" && !(keepAllowed && isAllowedAttribute(name))) stripAttributeNode(element, attribute, name);
      }
    };
    const neutralizeSubtree = function neutralizeSubtree2(root) {
      walkTree(root, (node) => {
        if (readNodeType(node) === NODE_TYPE.element) stripAttributes(node, true);
      });
    };
    const removeChildren = function removeChildren2(parent) {
      const childNodes = getChildNodes(parent);
      if (childNodes) arrayForEach(arraySlice(childNodes), (child) => {
        try {
          removeChild(parent, child);
        } catch (_2) {
        }
      });
    };
    const neutralizeRoot = function neutralizeRoot2(root) {
      walkTree(root, (node) => {
        if (readNodeType(node) === NODE_TYPE.element) stripAttributes(node, true);
      }, true);
      removeChildren(root);
      if (readNodeType(root) === NODE_TYPE.element) {
        stripAttributes(root, false);
        const shadowRoot = getShadowRoot(root);
        if (isDocumentFragment(shadowRoot)) removeChildren(shadowRoot);
      }
    };
    const collectLiveNodes = function collectLiveNodes2(root) {
      const nodes = [];
      walkTree(root, (node) => {
        nodes.push(node);
      }, true);
      return nodes;
    };
    const observeMirrorTargets = function observeMirrorTargets2(before) {
      let observer = null;
      if (!MutationObserver) return observer;
      arrayForEach(before, (node) => {
        if (readNodeType(node) === NODE_TYPE.element && transformCase(readNodeName(node)) === "selectedcontent") {
          observer = observer || new MutationObserver(() => void 0);
          observer.observe(node, { childList: true });
        }
      });
      return observer;
    };
    const neutralizeMirrorCopies = function neutralizeMirrorCopies2(observer) {
      arrayForEach(observer.takeRecords(), (record) => {
        arrayForEach(record.addedNodes, neutralizeSubtree);
        arrayForEach(record.removedNodes, neutralizeSubtree);
      });
      observer.disconnect();
    };
    const neutralizeEscapedElements = function neutralizeEscapedElements2(root, before) {
      const reachable = setCreate();
      arrayForEach(collectLiveNodes(root), (node) => {
        if (readNodeType(node) === NODE_TYPE.element) setAdd(reachable, node);
      });
      arrayForEach(before, (node) => {
        if (readNodeType(node) === NODE_TYPE.element && !setHas(reachable, node)) stripAttributes(node, true);
      });
    };
    const neutralizeDiscarded = function neutralizeDiscarded2(root, before) {
      let rootRemoved = false;
      arrayForEach(getRemoved(), (entry) => {
        if (objectHasOwnProperty(entry, "element")) {
          const element = entry.element;
          rootRemoved = rootRemoved || element === root;
          neutralizeSubtree(element);
        }
      });
      neutralizeEscapedElements(root, before);
      return rootRemoved;
    };
    const failClosed = function failClosed2(root, before) {
      neutralizeRoot(root);
      neutralizeDiscarded(root, before);
    };
    const MAX_UNVISITED_ROUNDS = 8;
    const TREE_KEPT_CHANGING = "the tree kept changing during in-place sanitization; refusing to return it";
    const markVisited = function markVisited2(node) {
      if (!visitedNodes) return;
      setAdd(visitedNodes, node);
      const returns = mapGet(returnCounts, node);
      if (returns === void 0) return;
      if (returns >= MAX_UNVISITED_ROUNDS) throw typeErrorCreate(TREE_KEPT_CHANGING);
      mapSet(returnCounts, node, returns + 1);
    };
    const unmarkVisited = function unmarkVisited2(node) {
      if (!visitedNodes) return;
      setDelete(visitedNodes, node);
      if (mapGet(returnCounts, node) === void 0) mapSet(returnCounts, node, 0);
    };
    const sanitizeUnvisitedIn = function sanitizeUnvisitedIn2(container, inShadow, root, original) {
      const iterator = createNodeIterator(container);
      let node;
      while (node = iterator.nextNode()) {
        if (!setHas(original, node) || setHas(visitedNodes, node)) continue;
        if (inShadow) runShadowNodeHooks(node);
        sanitizeNode(node, root);
      }
    };
    return {
      saveTracking,
      startTracking,
      restoreTracking,
      markVisited,
      unmarkVisited,
      neutralizeSubtree,
      neutralizePatchLinkage: function neutralizePatchLinkage(root) {
        if (!isSafeForXml()) return;
        walkTree(root, (node) => {
          const nodeType = readNodeType(node);
          if (nodeType === NODE_TYPE.processingInstruction || nodeType === NODE_TYPE.comment && regExpTest(COMMENT_MARKUP_PROBE, node.data)) {
            const parentNode = node === root ? null : getParentNode(node);
            if (parentNode) {
              arrayPush(getRemoved(), { element: node });
              removeChild(parentNode, node);
            }
            return false;
          }
          if (nodeType === NODE_TYPE.element) {
            const element = node;
            const patchsrc = getAttributeNode(element, "patchsrc");
            if (patchsrc) stripAttributeNode(element, patchsrc, "patchsrc");
            const linkage = getAttributeNode(element, "for");
            if (linkage && isPatchLinkageAttribute("for", transformCase(readNodeName(node)))) stripAttributeNode(element, linkage, "for");
          }
          return true;
        });
      },
      collectLiveNodes,
      observeMirrorTargets,
      neutralizeMirrorCopies,
      sanitizeUnvisitedNodes: function sanitizeUnvisitedNodes(root, before) {
        const visited = visitedNodes;
        let original = null;
        const getOriginal = () => {
          if (!original) {
            original = setCreate();
            arrayForEach(before, (beforeNode) => {
              setAdd(original, beforeNode);
            });
          }
          return original;
        };
        for (let round = 0; ; round++) {
          const live = collectLiveNodes(root);
          const containers = [root];
          let pending = false;
          arrayForEach(live, (node) => {
            if (readNodeType(node) === NODE_TYPE.documentFragment) arrayPush(containers, node);
            else if (!pending && !setHas(visited, node)) pending = setHas(getOriginal(), node);
          });
          if (!pending) return;
          if (round >= MAX_UNVISITED_ROUNDS) throw typeErrorCreate(TREE_KEPT_CHANGING);
          arrayForEach(containers, (container, index) => {
            sanitizeUnvisitedIn(container, index > 0, root, getOriginal());
          });
        }
      },
      neutralizeDiscarded,
      failClosed
    };
  }
  var LITERAL_TEXT_ELEMENTS = freeze(addToSet({}, [
    "style",
    "script",
    "xmp",
    "iframe",
    "noembed",
    "noframes",
    "plaintext",
    "noscript"
  ]));
  var ESCAPABLE_TEXT_ELEMENTS = freeze(addToSet({}, ["textarea", "title"]));
  var VOID_ELEMENTS = freeze(addToSet({}, [
    "area",
    "base",
    "basefont",
    "bgsound",
    "br",
    "col",
    "embed",
    "frame",
    "hr",
    "img",
    "input",
    "keygen",
    "link",
    "meta",
    "param",
    "source",
    "track",
    "wbr"
  ]));
  var getGlobal = function getGlobal2() {
    return typeof window === "undefined" ? null : window;
  };
  var _createTrustedTypesPolicy = function _createTrustedTypesPolicy2(trustedTypes, purifyHostElement) {
    if (typeof trustedTypes !== "object" || typeof trustedTypes.createPolicy !== "function") return null;
    let suffix = null;
    const ATTR_NAME = "data-tt-policy-suffix";
    if (purifyHostElement && purifyHostElement.hasAttribute(ATTR_NAME)) suffix = purifyHostElement.getAttribute(ATTR_NAME);
    const policyName = "dompurify" + (suffix ? "#" + suffix : "");
    try {
      return trustedTypes.createPolicy(policyName, {
        createHTML(html2) {
          return html2;
        },
        createScriptURL(scriptUrl) {
          return scriptUrl;
        }
      });
    } catch (_2) {
      console.warn("TrustedTypes policy " + policyName + " could not be created.");
      return null;
    }
  };
  var _createHooksMap = function _createHooksMap2() {
    return {
      afterSanitizeAttributes: [],
      afterSanitizeElements: [],
      afterSanitizeShadowDOM: [],
      beforeSanitizeAttributes: [],
      beforeSanitizeElements: [],
      beforeSanitizeShadowDOM: [],
      uponSanitizeAttribute: [],
      uponSanitizeElement: [],
      uponSanitizeShadowNode: []
    };
  };
  var _resolveSetOption = function _resolveSetOption2(cfg, key, fallback, options) {
    const base = objectHasOwnProperty(options, "base") ? options.base : null;
    return objectHasOwnProperty(cfg, key) && arrayIsArray(cfg[key]) ? addToSet(base ? cloneSet(base) : {}, cfg[key], options.transform) : fallback;
  };
  var _resolveObjectOption = function _resolveObjectOption2(cfg, key, fallback) {
    const value = objectHasOwnProperty(cfg, key) ? cfg[key] : void 0;
    return value && typeof value === "object" ? clone(value) : fallback;
  };
  function createDOMPurify() {
    let window2 = arguments.length > 0 && arguments[0] !== void 0 ? arguments[0] : getGlobal();
    const DOMPurify = (root) => createDOMPurify(root);
    DOMPurify.version = "3.5.3";
    DOMPurify.removed = [];
    if (!window2 || !window2.document || window2.document.nodeType !== NODE_TYPE.document || !window2.Element) {
      DOMPurify.isSupported = false;
      return DOMPurify;
    }
    let document2 = window2.document;
    const originalDocument = document2;
    const HTMLTemplateElement = window2.HTMLTemplateElement, Node = window2.Node, Element = window2.Element, NodeFilter = window2.NodeFilter, DOMParser = window2.DOMParser, MutationObserver = window2.MutationObserver, trustedTypes = window2.trustedTypes;
    const ElementPrototype = Element.prototype;
    const removeChild = lookupGetter(ElementPrototype, "removeChild");
    const removeAttributeNode = lookupGetter(ElementPrototype, "removeAttributeNode");
    const getAttributeNode = lookupGetter(ElementPrototype, "getAttributeNode");
    const getNextSibling = lookupGetter(ElementPrototype, "nextSibling");
    const closest = lookupGetter(ElementPrototype, "closest");
    const getChildNodes = lookupGetter(ElementPrototype, "childNodes");
    const getLastChild = lookupGetter(ElementPrototype, "lastChild");
    const getPreviousSibling = lookupGetter(ElementPrototype, "previousSibling");
    const getParentNode = lookupGetter(ElementPrototype, "parentNode");
    const getShadowRoot = lookupGetter(ElementPrototype, "shadowRoot");
    const getAttributes = lookupGetter(ElementPrototype, "attributes");
    const getLocalName = lookupGetter(ElementPrototype, "localName");
    const getNodeType = Node && Node.prototype ? lookupGetter(Node.prototype, "nodeType") : null;
    const getNodeName = Node && Node.prototype ? lookupGetter(Node.prototype, "nodeName") : null;
    const getOwnerDocument = Node && Node.prototype ? lookupGetter(Node.prototype, "ownerDocument") : null;
    const _readNodeType = function _readNodeType2(node) {
      return getNodeType ? getNodeType(node) : node.nodeType;
    };
    const _readNodeName = function _readNodeName2(node) {
      return getNodeName ? getNodeName(node) : node.nodeName;
    };
    const hostScript = originalDocument.currentScript;
    const currentScript = hostScript && getNodeName && stringToLowerCase(getNodeName(hostScript)) === "script" ? hostScript : null;
    const getNamespaceURI = lookupAccessor(ElementPrototype, "namespaceURI");
    const _readNamespaceURI = function _readNamespaceURI2(element) {
      return getNamespaceURI ? getNamespaceURI(element) : element.namespaceURI;
    };
    const _readAttributes = function _readAttributes2(node) {
      return _readNodeType(node) === NODE_TYPE.element ? getAttributes(node) : null;
    };
    if (typeof HTMLTemplateElement === "function") {
      const template = document2.createElement("template");
      if (template.content && template.content.ownerDocument) document2 = template.content.ownerDocument;
    }
    let trustedTypesPolicy;
    let emptyHTML = "";
    let defaultTrustedTypesPolicy;
    let defaultTrustedTypesPolicyResolved = false;
    let IN_TRUSTED_TYPES_POLICY = 0;
    const _assertNotInTrustedTypesPolicy = function _assertNotInTrustedTypesPolicy2() {
      if (IN_TRUSTED_TYPES_POLICY > 0) throw typeErrorCreate('A configured TRUSTED_TYPES_POLICY callback (createHTML or createScriptURL) must not call DOMPurify.sanitize, as that causes infinite recursion. Do not pass a policy whose callbacks wrap DOMPurify as TRUSTED_TYPES_POLICY; see the "DOMPurify and Trusted Types" section of the README.');
    };
    const _callTrustedTypesPolicy = function _callTrustedTypesPolicy2(method2, value) {
      _assertNotInTrustedTypesPolicy();
      IN_TRUSTED_TYPES_POLICY++;
      try {
        return trustedTypesPolicy[method2](value);
      } finally {
        IN_TRUSTED_TYPES_POLICY--;
      }
    };
    const _createTrustedHTML = function _createTrustedHTML2(html2) {
      return _callTrustedTypesPolicy("createHTML", html2);
    };
    const _createTrustedScriptURL = function _createTrustedScriptURL2(scriptUrl) {
      return _callTrustedTypesPolicy("createScriptURL", scriptUrl);
    };
    const _signOutput = function _signOutput2(html2) {
      return trustedTypesPolicy && RETURN_TRUSTED_TYPE ? _createTrustedHTML(html2) : html2;
    };
    const _getDefaultTrustedTypesPolicy = function _getDefaultTrustedTypesPolicy2() {
      if (!defaultTrustedTypesPolicyResolved) {
        defaultTrustedTypesPolicy = _createTrustedTypesPolicy(trustedTypes, currentScript);
        defaultTrustedTypesPolicyResolved = true;
      }
      return defaultTrustedTypesPolicy;
    };
    const _document = document2, implementation = _document.implementation, createNodeIterator = _document.createNodeIterator, createDocumentFragment = _document.createDocumentFragment, getElementsByTagName = _document.getElementsByTagName;
    const importNode = originalDocument.importNode, createElementNS = originalDocument.createElementNS;
    let hooks = _createHooksMap();
    DOMPurify.isSupported = Boolean(implementation) && typeof implementation.createDocument === "function";
    const MUSTACHE_EXPR$1 = MUSTACHE_EXPR, ERB_EXPR$1 = ERB_EXPR, TMPLIT_EXPR$1 = TMPLIT_EXPR, DATA_ATTR$1 = DATA_ATTR, ARIA_ATTR$1 = ARIA_ATTR, IS_SCRIPT_OR_DATA$1 = IS_SCRIPT_OR_DATA, ATTR_WHITESPACE$1 = ATTR_WHITESPACE, CUSTOM_ELEMENT$1 = CUSTOM_ELEMENT;
    let IS_ALLOWED_URI$1 = IS_ALLOWED_URI;
    let ALLOWED_TAGS = null;
    const DEFAULT_ALLOWED_TAGS = addToSet({}, [
      ...html$1,
      ...svg$1,
      ...svgFilters,
      ...mathMl$1,
      ...text
    ]);
    let ALLOWED_ATTR = null;
    const DEFAULT_ALLOWED_ATTR = addToSet({}, [
      ...html,
      ...svg,
      ...mathMl,
      ...xml
    ]);
    let CUSTOM_ELEMENT_HANDLING = null;
    let FORBID_TAGS = null;
    let FORBID_ATTR = null;
    let extraTagCheck = null;
    let extraAttrCheck = null;
    let ALLOW_ARIA_ATTR = true;
    let ALLOW_DATA_ATTR = true;
    let ALLOW_UNKNOWN_PROTOCOLS = false;
    let ALLOW_SELF_CLOSE_IN_ATTR = true;
    let SAFE_FOR_TEMPLATES = false;
    let SAFE_FOR_XML = true;
    let WHOLE_DOCUMENT = false;
    let SET_CONFIG = false;
    let SET_CONFIG_ALLOWED_TAGS = null;
    let SET_CONFIG_ALLOWED_ATTR = null;
    let FORCE_BODY = false;
    let RETURN_DOM = false;
    let RETURN_DOM_FRAGMENT = false;
    let RETURN_TRUSTED_TYPE = false;
    let SANITIZE_DOM = true;
    let SANITIZE_NAMED_PROPS = false;
    const SANITIZE_NAMED_PROPS_PREFIX = "user-content-";
    let KEEP_CONTENT = true;
    let IN_PLACE = false;
    let SANITIZED_SHADOW_ROOTS = null;
    let USE_PROFILES = false;
    let FORBID_CONTENTS = null;
    const DEFAULT_FORBID_CONTENTS = addToSet({}, [
      "annotation-xml",
      "audio",
      "colgroup",
      "desc",
      "foreignobject",
      "head",
      "iframe",
      "math",
      "mi",
      "mn",
      "mo",
      "ms",
      "mtext",
      "noembed",
      "noframes",
      "noscript",
      "plaintext",
      "script",
      "selectedcontent",
      "style",
      "svg",
      "template",
      "thead",
      "title",
      "video",
      "xmp"
    ]);
    let DATA_URI_TAGS = null;
    const DEFAULT_DATA_URI_TAGS = addToSet({}, [
      "audio",
      "video",
      "img",
      "source",
      "image",
      "track"
    ]);
    let URI_SAFE_ATTRIBUTES = null;
    const DEFAULT_URI_SAFE_ATTRIBUTES = addToSet({}, [
      "alt",
      "class",
      "for",
      "id",
      "label",
      "name",
      "pattern",
      "placeholder",
      "role",
      "summary",
      "title",
      "value",
      "style",
      "xmlns"
    ]);
    const MATHML_NAMESPACE = "http://www.w3.org/1998/Math/MathML";
    const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
    const HTML_NAMESPACE = "http://www.w3.org/1999/xhtml";
    let NAMESPACE = HTML_NAMESPACE;
    let ALLOWED_NAMESPACES = null;
    const DEFAULT_ALLOWED_NAMESPACES = addToSet({}, [
      MATHML_NAMESPACE,
      SVG_NAMESPACE,
      HTML_NAMESPACE
    ], stringToString);
    const DEFAULT_MATHML_TEXT_INTEGRATION_POINTS = freeze(addToSet({}, [
      "mi",
      "mo",
      "mn",
      "ms",
      "mtext"
    ]));
    let MATHML_TEXT_INTEGRATION_POINTS = null;
    const DEFAULT_HTML_INTEGRATION_POINTS = freeze(addToSet({}, ["annotation-xml"]));
    let HTML_INTEGRATION_POINTS = null;
    const DEFAULT_CUSTOM_ELEMENT_HANDLING = freeze(create(null));
    const COMMON_SVG_AND_HTML_ELEMENTS = addToSet({}, [
      "title",
      "style",
      "font",
      "a",
      "script"
    ]);
    let PARSER_MEDIA_TYPE = null;
    const SUPPORTED_PARSER_MEDIA_TYPES = ["application/xhtml+xml", "text/html"];
    const DEFAULT_PARSER_MEDIA_TYPE = "text/html";
    let transformCaseFunc = null;
    let CONFIG = null;
    let ACTIVE_CONFIG = null;
    const formElement = document2.createElement("form");
    const isRegexOrFunction = function isRegexOrFunction2(testValue) {
      return testValue instanceof RegExp || testValue instanceof Function;
    };
    const _parseConfig = function _parseConfig2() {
      let cfg = arguments.length > 0 && arguments[0] !== void 0 ? arguments[0] : {};
      if (!cfg || typeof cfg !== "object") cfg = {};
      cfg = clone(cfg);
      PARSER_MEDIA_TYPE = SUPPORTED_PARSER_MEDIA_TYPES.indexOf(cfg.PARSER_MEDIA_TYPE) === -1 ? DEFAULT_PARSER_MEDIA_TYPE : cfg.PARSER_MEDIA_TYPE;
      transformCaseFunc = PARSER_MEDIA_TYPE === "application/xhtml+xml" ? stringToString : stringToLowerCase;
      ALLOWED_TAGS = _resolveSetOption(cfg, "ALLOWED_TAGS", DEFAULT_ALLOWED_TAGS, { transform: transformCaseFunc });
      ALLOWED_ATTR = _resolveSetOption(cfg, "ALLOWED_ATTR", DEFAULT_ALLOWED_ATTR, { transform: transformCaseFunc });
      ALLOWED_NAMESPACES = _resolveSetOption(cfg, "ALLOWED_NAMESPACES", DEFAULT_ALLOWED_NAMESPACES, { transform: stringToString });
      URI_SAFE_ATTRIBUTES = _resolveSetOption(cfg, "ADD_URI_SAFE_ATTR", DEFAULT_URI_SAFE_ATTRIBUTES, {
        transform: transformCaseFunc,
        base: DEFAULT_URI_SAFE_ATTRIBUTES
      });
      DATA_URI_TAGS = _resolveSetOption(cfg, "ADD_DATA_URI_TAGS", DEFAULT_DATA_URI_TAGS, {
        transform: transformCaseFunc,
        base: DEFAULT_DATA_URI_TAGS
      });
      FORBID_CONTENTS = _resolveSetOption(cfg, "FORBID_CONTENTS", DEFAULT_FORBID_CONTENTS, { transform: transformCaseFunc });
      FORBID_TAGS = _resolveSetOption(cfg, "FORBID_TAGS", create(null), { transform: transformCaseFunc });
      FORBID_ATTR = _resolveSetOption(cfg, "FORBID_ATTR", create(null), { transform: transformCaseFunc });
      USE_PROFILES = objectHasOwnProperty(cfg, "USE_PROFILES") ? cfg.USE_PROFILES && typeof cfg.USE_PROFILES === "object" ? clone(cfg.USE_PROFILES) : cfg.USE_PROFILES : false;
      ALLOW_ARIA_ATTR = cfg.ALLOW_ARIA_ATTR !== false;
      ALLOW_DATA_ATTR = cfg.ALLOW_DATA_ATTR !== false;
      ALLOW_UNKNOWN_PROTOCOLS = cfg.ALLOW_UNKNOWN_PROTOCOLS || false;
      ALLOW_SELF_CLOSE_IN_ATTR = cfg.ALLOW_SELF_CLOSE_IN_ATTR !== false;
      SAFE_FOR_TEMPLATES = cfg.SAFE_FOR_TEMPLATES || false;
      SAFE_FOR_XML = cfg.SAFE_FOR_XML !== false;
      WHOLE_DOCUMENT = cfg.WHOLE_DOCUMENT || false;
      RETURN_DOM = cfg.RETURN_DOM || false;
      RETURN_DOM_FRAGMENT = cfg.RETURN_DOM_FRAGMENT || false;
      RETURN_TRUSTED_TYPE = cfg.RETURN_TRUSTED_TYPE || false;
      FORCE_BODY = cfg.FORCE_BODY || false;
      SANITIZE_DOM = cfg.SANITIZE_DOM !== false;
      SANITIZE_NAMED_PROPS = cfg.SANITIZE_NAMED_PROPS || false;
      KEEP_CONTENT = cfg.KEEP_CONTENT !== false;
      IN_PLACE = cfg.IN_PLACE || false;
      IS_ALLOWED_URI$1 = isRegex(cfg.ALLOWED_URI_REGEXP) ? cfg.ALLOWED_URI_REGEXP : IS_ALLOWED_URI;
      NAMESPACE = typeof cfg.NAMESPACE === "string" ? cfg.NAMESPACE : HTML_NAMESPACE;
      MATHML_TEXT_INTEGRATION_POINTS = _resolveObjectOption(cfg, "MATHML_TEXT_INTEGRATION_POINTS", DEFAULT_MATHML_TEXT_INTEGRATION_POINTS);
      HTML_INTEGRATION_POINTS = _resolveObjectOption(cfg, "HTML_INTEGRATION_POINTS", DEFAULT_HTML_INTEGRATION_POINTS);
      const customElementHandling = _resolveObjectOption(cfg, "CUSTOM_ELEMENT_HANDLING", DEFAULT_CUSTOM_ELEMENT_HANDLING);
      CUSTOM_ELEMENT_HANDLING = create(null);
      if (objectHasOwnProperty(customElementHandling, "tagNameCheck") && isRegexOrFunction(customElementHandling.tagNameCheck)) CUSTOM_ELEMENT_HANDLING.tagNameCheck = customElementHandling.tagNameCheck;
      if (objectHasOwnProperty(customElementHandling, "attributeNameCheck") && isRegexOrFunction(customElementHandling.attributeNameCheck)) CUSTOM_ELEMENT_HANDLING.attributeNameCheck = customElementHandling.attributeNameCheck;
      if (objectHasOwnProperty(customElementHandling, "allowCustomizedBuiltInElements") && typeof customElementHandling.allowCustomizedBuiltInElements === "boolean") CUSTOM_ELEMENT_HANDLING.allowCustomizedBuiltInElements = customElementHandling.allowCustomizedBuiltInElements;
      seal(CUSTOM_ELEMENT_HANDLING);
      if (SAFE_FOR_TEMPLATES) ALLOW_DATA_ATTR = false;
      if (RETURN_DOM_FRAGMENT) RETURN_DOM = true;
      if (USE_PROFILES) {
        if ((objectHasOwnProperty(cfg, "ALLOWED_TAGS") || objectHasOwnProperty(cfg, "ALLOWED_ATTR")) && typeof console !== "undefined" && typeof console.warn === "function") console.warn("DOMPurify: USE_PROFILES overrides ALLOWED_TAGS and ALLOWED_ATTR. Do not use these options together.");
        ALLOWED_TAGS = addToSet({}, text);
        ALLOWED_ATTR = create(null);
        if (USE_PROFILES.html === true) {
          addToSet(ALLOWED_TAGS, html$1);
          addToSet(ALLOWED_ATTR, html);
        }
        if (USE_PROFILES.svg === true) {
          addToSet(ALLOWED_TAGS, svg$1);
          addToSet(ALLOWED_ATTR, svg);
          addToSet(ALLOWED_ATTR, xml);
        }
        if (USE_PROFILES.svgFilters === true) {
          addToSet(ALLOWED_TAGS, svgFilters);
          addToSet(ALLOWED_ATTR, svg);
          addToSet(ALLOWED_ATTR, xml);
        }
        if (USE_PROFILES.mathMl === true) {
          addToSet(ALLOWED_TAGS, mathMl$1);
          addToSet(ALLOWED_ATTR, mathMl);
          addToSet(ALLOWED_ATTR, xml);
        }
      }
      extraTagCheck = null;
      extraAttrCheck = null;
      if (objectHasOwnProperty(cfg, "ADD_TAGS")) {
        if (typeof cfg.ADD_TAGS === "function") extraTagCheck = cfg.ADD_TAGS;
        else if (arrayIsArray(cfg.ADD_TAGS)) {
          if (ALLOWED_TAGS === DEFAULT_ALLOWED_TAGS) ALLOWED_TAGS = cloneSet(ALLOWED_TAGS);
          addToSet(ALLOWED_TAGS, cfg.ADD_TAGS, transformCaseFunc);
        }
      }
      if (objectHasOwnProperty(cfg, "ADD_ATTR")) {
        if (typeof cfg.ADD_ATTR === "function") extraAttrCheck = cfg.ADD_ATTR;
        else if (arrayIsArray(cfg.ADD_ATTR)) {
          if (ALLOWED_ATTR === DEFAULT_ALLOWED_ATTR) ALLOWED_ATTR = cloneSet(ALLOWED_ATTR);
          addToSet(ALLOWED_ATTR, cfg.ADD_ATTR, transformCaseFunc);
        }
      }
      if (objectHasOwnProperty(cfg, "ADD_FORBID_CONTENTS") && arrayIsArray(cfg.ADD_FORBID_CONTENTS)) {
        if (FORBID_CONTENTS === DEFAULT_FORBID_CONTENTS) FORBID_CONTENTS = cloneSet(FORBID_CONTENTS);
        addToSet(FORBID_CONTENTS, cfg.ADD_FORBID_CONTENTS, transformCaseFunc);
      }
      if (KEEP_CONTENT) ALLOWED_TAGS["#text"] = true;
      if (WHOLE_DOCUMENT) addToSet(ALLOWED_TAGS, [
        "html",
        "head",
        "body"
      ]);
      if (ALLOWED_TAGS.table) {
        ALLOWED_TAGS.tbody = true;
        delete FORBID_TAGS.tbody;
      }
      if (cfg.TRUSTED_TYPES_POLICY) {
        if (typeof cfg.TRUSTED_TYPES_POLICY.createHTML !== "function") throw typeErrorCreate('TRUSTED_TYPES_POLICY configuration option must provide a "createHTML" hook.');
        if (typeof cfg.TRUSTED_TYPES_POLICY.createScriptURL !== "function") throw typeErrorCreate('TRUSTED_TYPES_POLICY configuration option must provide a "createScriptURL" hook.');
        const previousTrustedTypesPolicy = trustedTypesPolicy;
        trustedTypesPolicy = cfg.TRUSTED_TYPES_POLICY;
        try {
          emptyHTML = _createTrustedHTML("");
        } catch (error) {
          trustedTypesPolicy = previousTrustedTypesPolicy;
          throw error;
        }
      } else if (cfg.TRUSTED_TYPES_POLICY === null) {
        trustedTypesPolicy = void 0;
        emptyHTML = "";
      } else {
        if (trustedTypesPolicy === void 0) trustedTypesPolicy = _getDefaultTrustedTypesPolicy();
        if (trustedTypesPolicy && typeof emptyHTML === "string") emptyHTML = _createTrustedHTML("");
      }
      CONFIG = freeze(cfg);
    };
    const ALL_SVG_TAGS = addToSet({}, [
      ...svg$1,
      ...svgFilters,
      ...svgDisallowed
    ]);
    const ALL_MATHML_TAGS = addToSet({}, [...mathMl$1, ...mathMlDisallowed]);
    const _checkSvgNamespace = function _checkSvgNamespace2(tagName, parentNamespace, parentTagName) {
      if (parentNamespace === HTML_NAMESPACE) return tagName === "svg";
      if (parentNamespace === MATHML_NAMESPACE) return tagName === "svg" && (parentTagName === "annotation-xml" || MATHML_TEXT_INTEGRATION_POINTS[parentTagName]);
      return Boolean(ALL_SVG_TAGS[tagName]);
    };
    const _checkMathMlNamespace = function _checkMathMlNamespace2(tagName, parentNamespace, parentTagName) {
      if (parentNamespace === HTML_NAMESPACE) return tagName === "math";
      if (parentNamespace === SVG_NAMESPACE) return tagName === "math" && HTML_INTEGRATION_POINTS[parentTagName];
      return Boolean(ALL_MATHML_TAGS[tagName]);
    };
    const _checkHtmlNamespace = function _checkHtmlNamespace2(tagName, parentNamespace, parentTagName) {
      if (parentNamespace === SVG_NAMESPACE && !HTML_INTEGRATION_POINTS[parentTagName]) return false;
      if (parentNamespace === MATHML_NAMESPACE && !MATHML_TEXT_INTEGRATION_POINTS[parentTagName]) return false;
      return !ALL_MATHML_TAGS[tagName] && (COMMON_SVG_AND_HTML_ELEMENTS[tagName] || !ALL_SVG_TAGS[tagName]);
    };
    const _hasDisallowedLocalName = function _hasDisallowedLocalName2(element) {
      const localName = getLocalName(element);
      if (typeof localName !== "string") return false;
      const localTag = transformCaseFunc(localName);
      if (localTag === transformCaseFunc(_readNodeName(element)) || !DEFAULT_ALLOWED_NAMESPACES[_readNamespaceURI(element)]) return false;
      return Boolean(FORBID_TAGS[localTag] || !ALLOWED_TAGS[localTag] && !(extraTagCheck && extraTagCheck(localTag)));
    };
    const _checkValidNamespace = function _checkValidNamespace2(element) {
      if (_hasDisallowedLocalName(element)) return false;
      const elementNamespace = _readNamespaceURI(element);
      const tagName = stringToLowerCase(_readNodeName(element));
      const parentNode = getParentNode(element);
      let parentNamespace = NAMESPACE;
      let parentTagName = "template";
      if (parentNode && _readNodeType(parentNode) === NODE_TYPE.element) {
        parentNamespace = _readNamespaceURI(parentNode);
        parentTagName = stringToLowerCase(_readNodeName(parentNode));
      }
      if (!ALLOWED_NAMESPACES[elementNamespace]) return false;
      if (elementNamespace === SVG_NAMESPACE) return _checkSvgNamespace(tagName, parentNamespace, parentTagName);
      if (elementNamespace === MATHML_NAMESPACE) return _checkMathMlNamespace(tagName, parentNamespace, parentTagName);
      if (elementNamespace === HTML_NAMESPACE) return _checkHtmlNamespace(tagName, parentNamespace, parentTagName);
      return PARSER_MEDIA_TYPE === "application/xhtml+xml";
    };
    const _forceRemove = function _forceRemove2(node) {
      arrayPush(DOMPurify.removed, { element: node });
      inPlaceTree.unmarkVisited(node);
      const parentNode = node ? getParentNode(node) : null;
      if (!parentNode) throw typeErrorCreate("a node selected for removal could not be detached from its tree and cannot be safely returned; refusing to sanitize in place");
      removeChild(parentNode, node);
    };
    const _stripAttributeNode = function _stripAttributeNode2(element, attribute, name) {
      try {
        removeAttributeNode(element, attribute);
      } catch (_2) {
        try {
          element.removeAttribute(name);
        } catch (_3) {
        }
      }
    };
    const _removeAttribute = function _removeAttribute2(name, element, attr) {
      if (!attr) try {
        attr = getAttributeNode(element, name);
      } catch (_2) {
        attr = null;
      }
      arrayPush(DOMPurify.removed, {
        attribute: attr || null,
        from: element
      });
      if (attr) _stripAttributeNode(element, attr, name);
      else try {
        element.removeAttribute(name);
      } catch (_2) {
      }
      if (name === "is") {
        if (RETURN_DOM || RETURN_DOM_FRAGMENT) try {
          _forceRemove(element);
        } catch (_2) {
        }
        else try {
          element.setAttribute(name, "");
        } catch (_2) {
        }
      }
    };
    const _isPatchLinkageAttribute = function _isPatchLinkageAttribute2(lcName, lcTag) {
      if (!SAFE_FOR_XML) return false;
      if (lcName === "patchsrc") return true;
      return lcName === "for" && lcTag !== "label" && lcTag !== "output";
    };
    const inPlaceTree = createInPlaceSanitizer({
      getAttributes,
      getAttributeNode,
      getChildNodes,
      getLastChild,
      getPreviousSibling,
      getParentNode,
      getShadowRoot,
      removeChild,
      MutationObserver,
      readNodeType: _readNodeType,
      readNodeName: _readNodeName,
      isDocumentFragment: (value) => _isDocumentFragment(value),
      stripAttributeNode: _stripAttributeNode,
      isPatchLinkageAttribute: _isPatchLinkageAttribute,
      transformCase: (name) => transformCaseFunc(name),
      isAllowedAttribute: (name) => Boolean(ALLOWED_ATTR[transformCaseFunc(name)]),
      isSafeForXml: () => SAFE_FOR_XML,
      getRemoved: () => DOMPurify.removed,
      createNodeIterator: (root) => _createNodeIterator(root),
      sanitizeNode(node, root) {
        _sanitizeNode(node, root);
      },
      runShadowNodeHooks(node) {
        _executeHooks(hooks.uponSanitizeShadowNode, node, null);
      }
    });
    const _removeForceBodyMarker = function _removeForceBodyMarker2(body2) {
      const marker = getChildNodes(body2)[0];
      if (marker && stringToLowerCase(_readNodeName(marker)) === "remove") _forceRemove(marker);
    };
    const _initDocument = function _initDocument2(dirty) {
      let doc = null;
      let leadingWhitespace = null;
      if (FORCE_BODY) dirty = "<remove></remove>" + dirty;
      else {
        const matches = stringMatch(dirty, LEADING_WHITESPACE);
        leadingWhitespace = matches && matches[0];
      }
      if (PARSER_MEDIA_TYPE === "application/xhtml+xml" && NAMESPACE === HTML_NAMESPACE) dirty = '<html xmlns="http://www.w3.org/1999/xhtml"><head></head><body>' + dirty + "</body></html>";
      const dirtyPayload = trustedTypesPolicy ? _createTrustedHTML(dirty) : dirty;
      if (NAMESPACE === HTML_NAMESPACE) try {
        doc = new DOMParser().parseFromString(dirtyPayload, PARSER_MEDIA_TYPE);
      } catch (_2) {
      }
      if (!doc || !doc.documentElement) {
        doc = implementation.createDocument(NAMESPACE, "template", null);
        try {
          doc.documentElement.innerHTML = dirtyPayload;
        } catch (_2) {
        }
      }
      const body2 = doc.body || doc.documentElement;
      if (FORCE_BODY) _removeForceBodyMarker(body2);
      if (dirty && leadingWhitespace) body2.insertBefore(document2.createTextNode(leadingWhitespace), body2.childNodes[0] || null);
      if (NAMESPACE === HTML_NAMESPACE) return getElementsByTagName.call(doc, WHOLE_DOCUMENT ? "html" : "body")[0];
      return WHOLE_DOCUMENT ? doc.documentElement : body2;
    };
    const _createNodeIterator = function _createNodeIterator2(root) {
      let characterDataOnly = arguments.length > 1 && arguments[1] !== void 0 ? arguments[1] : false;
      const doc = getOwnerDocument ? getOwnerDocument(root) : root.ownerDocument;
      return createNodeIterator.call(doc || root, root, (characterDataOnly ? 0 : NodeFilter.SHOW_ELEMENT) | NodeFilter.SHOW_COMMENT | NodeFilter.SHOW_TEXT | NodeFilter.SHOW_PROCESSING_INSTRUCTION | NodeFilter.SHOW_CDATA_SECTION, null);
    };
    const _stripTemplateExpressions = function _stripTemplateExpressions2(value) {
      value = stringReplace(value, MUSTACHE_EXPR$1, " ");
      value = stringReplace(value, ERB_EXPR$1, " ");
      value = stringReplace(value, TMPLIT_EXPR$1, " ");
      return value;
    };
    const _scrubTemplateExpressions2 = function _scrubTemplateExpressions(node) {
      var _node$querySelectorAl;
      _scrubOwnCharacterData(node);
      const templates = (_node$querySelectorAl = node.querySelectorAll) === null || _node$querySelectorAl === void 0 ? void 0 : _node$querySelectorAl.call(node, "template");
      if (templates) arrayForEach(templates, (tmpl) => {
        if (_isDocumentFragment(tmpl.content)) _scrubTemplateExpressions2(tmpl.content);
      });
    };
    const TABLE_STRUCTURE = "table,tbody,thead,tfoot,tr,colgroup";
    const TABLE_PARTS = "caption,col,colgroup,tbody,td,tfoot,th,thead,tr";
    const TABLE_REORDERING_PARTS = "caption caption,caption col,caption colgroup,caption tbody,caption td,caption tfoot,caption th,caption thead,caption tr,td caption,td col,td colgroup,td tbody,td td,td tfoot,td th,td thead,td tr,th caption,th col,th colgroup,th tbody,th td,th tfoot,th th,th thead,th tr";
    const TABLE_ROOTS = addToSet({}, [
      "table",
      "tbody",
      "thead",
      "tfoot",
      "tr",
      "colgroup"
    ]);
    const TABLE_CONTENT = addToSet({}, [
      "caption",
      "colgroup",
      "col",
      "thead",
      "tbody",
      "tfoot",
      "tr",
      "td",
      "th",
      "style",
      "script",
      "template"
    ]);
    const _fosterTableContent = function _fosterTableContent2(root) {
      var _root$querySelectorAl;
      if (PARSER_MEDIA_TYPE === "application/xhtml+xml") return;
      const structures = (_root$querySelectorAl = root.querySelectorAll) === null || _root$querySelectorAl === void 0 ? void 0 : _root$querySelectorAl.call(root, TABLE_STRUCTURE);
      if (!structures || structures.length === 0) return;
      arrayForEach(structures, (structure) => {
        arrayForEach(arraySlice(getChildNodes(structure)), (child) => {
          const nodeType = _readNodeType(child);
          if (!(nodeType === NODE_TYPE.text ? regExpTest(NON_WHITESPACE, child.data) : nodeType === NODE_TYPE.element && !TABLE_CONTENT[stringToLowerCase(_readNodeName(child))])) return;
          let table = structure;
          while (table && stringToLowerCase(_readNodeName(table)) !== "table") table = table === root ? null : getParentNode(table);
          const tableParent = table && table !== root ? getParentNode(table) : null;
          if (tableParent) try {
            tableParent.insertBefore(child, table);
          } catch (_2) {
          }
        });
      });
    };
    const _tablePartReorders = function _tablePartReorders2(root) {
      var _root$querySelectorAl2, _root$querySelectorAl3;
      if (PARSER_MEDIA_TYPE === "application/xhtml+xml") return false;
      if (_readNodeType(root) === NODE_TYPE.element && TABLE_ROOTS[stringToLowerCase(_readNodeName(root))]) return true;
      const bareParts = (_root$querySelectorAl2 = root.querySelectorAll) === null || _root$querySelectorAl2 === void 0 ? void 0 : _root$querySelectorAl2.call(root, TABLE_PARTS);
      let reorders = false;
      if (bareParts) arrayForEach(bareParts, (part) => {
        reorders = reorders || !closest(part, "table");
      });
      if (reorders) return true;
      const parts = (_root$querySelectorAl3 = root.querySelectorAll) === null || _root$querySelectorAl3 === void 0 ? void 0 : _root$querySelectorAl3.call(root, TABLE_REORDERING_PARTS);
      if (!parts || parts.length === 0) return false;
      arrayForEach(parts, (part) => {
        if (reorders) return;
        const parent = getParentNode(part);
        const nearest = parent && _readNodeType(parent) === NODE_TYPE.element ? closest(parent, "table,caption,td,th") : null;
        if (nearest && stringToLowerCase(_readNodeName(nearest)) !== "table") reorders = true;
      });
      return reorders;
    };
    const MARKER_TAIL_CHARS = "{}%$<";
    const MARKER_HEAD_CHARS = "{}%>";
    const _mayFormMarker = function _mayFormMarker2(trailing, leading) {
      return stringIndexOf(trailing, "{") !== -1 && stringIndexOf(leading, "{") !== -1 || stringIndexOf(trailing, "}") !== -1 && stringIndexOf(leading, "}") !== -1 || stringIndexOf(trailing, "$") !== -1 && stringIndexOf(leading, "{") !== -1 || stringIndexOf(trailing, "<") !== -1 && stringIndexOf(leading, "%") !== -1 || stringIndexOf(trailing, "%") !== -1 && stringIndexOf(leading, ">") !== -1;
    };
    const _scrubOwnCharacterData = function _scrubOwnCharacterData2(node) {
      _fosterTableContent(node);
      node.normalize();
      const walker = _createNodeIterator(node, true);
      let previousText = null;
      const trailingHalfNodes = [];
      let trailingChars = "";
      let leadingChars = "";
      let currentNode = walker.nextNode();
      while (currentNode) {
        let data = currentNode.data;
        if (regExpTest(NUL, data)) {
          data = stringReplace(data, NUL, "");
          currentNode.data = data;
        }
        if (regExpTest(TMPL_MARKER, data)) {
          data = _stripTemplateExpressions(data);
          currentNode.data = data;
        }
        if (data && _readNodeType(currentNode) === NODE_TYPE.text) {
          const first = data[0];
          const last = data.slice(-1);
          if (stringIndexOf(MARKER_TAIL_CHARS, last) !== -1) {
            trailingChars += last;
            arrayPush(trailingHalfNodes, currentNode);
          }
          if (stringIndexOf(MARKER_HEAD_CHARS, first) !== -1) leadingChars += first;
          if (previousText) {
            const tail = previousText.data;
            const boundary = tail[tail.length - 1] + data[0];
            if (regExpTest(TMPL_MARKER, boundary)) previousText.data = _stripTemplateExpressions(tail + data[0]);
          }
          previousText = currentNode;
        }
        currentNode = walker.nextNode();
      }
      if (_mayFormMarker(trailingChars, leadingChars) && _tablePartReorders(node)) arrayForEach(trailingHalfNodes, (textNode) => {
        textNode.data = stringReplace(textNode.data, TMPL_MARKER_TRAILING, "");
      });
    };
    const _isClobbered = function _isClobbered2(element) {
      const realTagName = getNodeName ? getNodeName(element) : null;
      if (typeof realTagName !== "string") return false;
      if (transformCaseFunc(realTagName) !== "form") return false;
      return typeof element.nodeName !== "string" || typeof element.textContent !== "string" || typeof element.removeChild !== "function" || element.attributes !== getAttributes(element) || typeof element.removeAttribute !== "function" || typeof element.removeAttributeNode !== "function" || typeof element.getAttributeNode !== "function" || typeof element.setAttribute !== "function" || typeof element.namespaceURI !== "string" || typeof element.insertBefore !== "function" || typeof element.hasChildNodes !== "function" || element.nodeType !== getNodeType(element) || element.childNodes !== getChildNodes(element);
    };
    const _nodeTypeOf = function _nodeTypeOf2(value) {
      if (!getNodeType || typeof value !== "object" || value === null) return null;
      try {
        const nodeType = getNodeType(value);
        return typeof nodeType === "number" ? nodeType : null;
      } catch (_2) {
        return null;
      }
    };
    const _isDocumentFragment = function _isDocumentFragment2(value) {
      return _nodeTypeOf(value) === NODE_TYPE.documentFragment;
    };
    const _isNode = function _isNode2(value) {
      return _nodeTypeOf(value) !== null;
    };
    function _executeHooks(hooks2, currentNode, data) {
      if (hooks2.length === 0) return;
      arrayForEach(hooks2, (hook) => {
        hook.call(DOMPurify, currentNode, data, CONFIG);
      });
    }
    const _isMalformedElement = function _isMalformedElement2(currentNode, tagName) {
      const isVoid = Boolean(VOID_ELEMENTS[tagName]);
      const literal = Boolean(LITERAL_TEXT_ELEMENTS[tagName]);
      if (!isVoid && !literal && !ESCAPABLE_TEXT_ELEMENTS[tagName]) return false;
      if (_readNamespaceURI(currentNode) !== HTML_NAMESPACE) return false;
      if (isVoid) return currentNode.hasChildNodes();
      if (_isNode(currentNode.firstElementChild)) return true;
      return literal && typeof currentNode.textContent === "string" && regExpTest(ELEMENT_MARKUP_PROBE, currentNode.textContent);
    };
    const _failsProbeWithoutComments = function _failsProbeWithoutComments2(element) {
      const others = [];
      let hasComment = false;
      let hasElement = false;
      arrayForEach(arraySlice(getChildNodes(element)), (child) => {
        const childType = _readNodeType(child);
        if (childType === NODE_TYPE.comment) hasComment = true;
        else if (childType === NODE_TYPE.element) hasElement = true;
        else arrayPush(others, child);
      });
      if (!hasComment || hasElement) return true;
      try {
        const copy = createElementNS.call(getOwnerDocument(element), _readNamespaceURI(element), getLocalName(element));
        arrayForEach(others, (child) => {
          copy.appendChild(child.cloneNode());
        });
        return regExpTest(ELEMENT_MARKUP_PROBE, copy.innerHTML);
      } catch (_2) {
        return true;
      }
    };
    const _isUnsafeNode = function _isUnsafeNode2(currentNode, tagName, nodeType, root) {
      if (SAFE_FOR_XML && nodeType === NODE_TYPE.element && !(tagName === "body" && getParentNode(currentNode) === root) && currentNode.hasChildNodes() && !_isNode(currentNode.firstElementChild) && regExpTest(ELEMENT_MARKUP_PROBE, currentNode.textContent) && regExpTest(ELEMENT_MARKUP_PROBE, currentNode.innerHTML) && _failsProbeWithoutComments(currentNode)) return true;
      if (SAFE_FOR_XML && nodeType === NODE_TYPE.element && _isMalformedElement(currentNode, tagName)) return true;
      if (nodeType === NODE_TYPE.processingInstruction) return true;
      if (SAFE_FOR_TEMPLATES && nodeType === NODE_TYPE.element && regExpTest(TMPL_NAME_CHARS, tagName)) return true;
      if (SAFE_FOR_XML && nodeType === NODE_TYPE.comment && regExpTest(COMMENT_UNSAFE, currentNode.data)) return true;
      return false;
    };
    const _matchesNameCheck = function _matchesNameCheck2(check, name) {
      if (check instanceof RegExp) return regExpTest(check, name);
      if (check instanceof Function) {
        for (var _len = arguments.length, args = new Array(_len > 2 ? _len - 2 : 0), _key = 2; _key < _len; _key++) args[_key - 2] = arguments[_key];
        return Boolean(check(name, ...args));
      }
      return false;
    };
    const _sanitizeDisallowedNode = function _sanitizeDisallowedNode2(currentNode, tagName, root) {
      if (!FORBID_TAGS[tagName] && _isBasicCustomElement(tagName) && _matchesNameCheck(CUSTOM_ELEMENT_HANDLING.tagNameCheck, tagName)) return false;
      if (KEEP_CONTENT && !FORBID_CONTENTS[tagName] && !FORBID_CONTENTS[stringToLowerCase(tagName)]) {
        const parentNode = getParentNode(currentNode);
        const childNodes = getChildNodes(currentNode);
        if (childNodes && parentNode && currentNode !== root) {
          const children = arraySlice(childNodes);
          for (let i = children.length - 1; i >= 0; --i) parentNode.insertBefore(children[i], getNextSibling(currentNode));
        }
      }
      _forceRemove(currentNode);
      return true;
    };
    const _forkSharedAllowlist = function _forkSharedAllowlist2(hookList, set, defaultSet, setConfigSet) {
      if (hookList.length === 0) return set;
      return set === defaultSet || set === setConfigSet ? cloneSet(set) : set;
    };
    const _handleHookDetachedNode = function _handleHookDetachedNode2(currentNode, root) {
      if (currentNode === root || getParentNode(currentNode) !== null) return false;
      if (IN_PLACE) inPlaceTree.neutralizeSubtree(currentNode);
      inPlaceTree.unmarkVisited(currentNode);
      return true;
    };
    const _sanitizeElements = function _sanitizeElements2(currentNode, root) {
      inPlaceTree.markVisited(currentNode);
      _executeHooks(hooks.beforeSanitizeElements, currentNode, null);
      if (_handleHookDetachedNode(currentNode, root)) return true;
      if (_isClobbered(currentNode)) {
        _forceRemove(currentNode);
        return true;
      }
      const tagName = transformCaseFunc(_readNodeName(currentNode));
      const nodeType = _readNodeType(currentNode);
      ALLOWED_TAGS = _forkSharedAllowlist(hooks.uponSanitizeElement, ALLOWED_TAGS, DEFAULT_ALLOWED_TAGS, SET_CONFIG_ALLOWED_TAGS);
      _executeHooks(hooks.uponSanitizeElement, currentNode, {
        tagName,
        allowedTags: ALLOWED_TAGS
      });
      if (_handleHookDetachedNode(currentNode, root)) return true;
      if (_isUnsafeNode(currentNode, tagName, nodeType, root)) {
        _forceRemove(currentNode);
        return true;
      }
      if ((FORBID_TAGS[tagName] || !ALLOWED_TAGS[tagName] && !(extraTagCheck && extraTagCheck(tagName))) && _sanitizeDisallowedNode(currentNode, tagName, root)) return true;
      if (nodeType === NODE_TYPE.element && !_checkValidNamespace(currentNode)) {
        _forceRemove(currentNode);
        return true;
      }
      if ((tagName === "noscript" || tagName === "noembed" || tagName === "noframes") && regExpTest(FALLBACK_TAG_CLOSE, currentNode.innerHTML)) {
        _forceRemove(currentNode);
        return true;
      }
      if (SAFE_FOR_TEMPLATES && nodeType === NODE_TYPE.text) {
        const text2 = currentNode.textContent;
        const content = _stripTemplateExpressions(text2);
        if (text2 !== content) {
          arrayPush(DOMPurify.removed, { element: currentNode.cloneNode() });
          currentNode.textContent = content;
        }
      }
      _executeHooks(hooks.afterSanitizeElements, currentNode, null);
      return _handleHookDetachedNode(currentNode, root);
    };
    const _isValidAttribute = function _isValidAttribute2(lcTag, lcName, value) {
      if (FORBID_ATTR[lcName]) return false;
      if (_isPatchLinkageAttribute(lcName, lcTag)) return false;
      if (SANITIZE_DOM && (lcName === "id" || lcName === "name") && (value in document2 || value in formElement)) return false;
      if (ALLOW_DATA_ATTR && regExpTest(DATA_ATTR$1, lcName)) return true;
      if (ALLOW_ARIA_ATTR && regExpTest(ARIA_ATTR$1, lcName)) return true;
      if (!(ALLOWED_ATTR[lcName] || extraAttrCheck && extraAttrCheck(lcName, lcTag))) return _isBasicCustomElement(lcTag) && _matchesNameCheck(CUSTOM_ELEMENT_HANDLING.tagNameCheck, lcTag) && _matchesNameCheck(CUSTOM_ELEMENT_HANDLING.attributeNameCheck, lcName, lcTag) || lcName === "is" && CUSTOM_ELEMENT_HANDLING.allowCustomizedBuiltInElements && _matchesNameCheck(CUSTOM_ELEMENT_HANDLING.tagNameCheck, value);
      if (URI_SAFE_ATTRIBUTES[lcName]) return true;
      const compactValue = stringReplace(value, ATTR_WHITESPACE$1, "");
      if (regExpTest(IS_ALLOWED_URI$1, compactValue)) return true;
      if ((lcName === "src" || lcName === "xlink:href" || lcName === "href") && lcTag !== "script" && stringIndexOf(value, "data:") === 0 && DATA_URI_TAGS[lcTag]) return true;
      if (ALLOW_UNKNOWN_PROTOCOLS && !regExpTest(IS_SCRIPT_OR_DATA$1, compactValue)) return true;
      return !value;
    };
    const RESERVED_CUSTOM_ELEMENT_NAMES = addToSet({}, [
      "annotation-xml",
      "color-profile",
      "font-face",
      "font-face-format",
      "font-face-name",
      "font-face-src",
      "font-face-uri",
      "missing-glyph"
    ]);
    const _isBasicCustomElement = function _isBasicCustomElement2(tagName) {
      return !RESERVED_CUSTOM_ELEMENT_NAMES[stringToLowerCase(tagName)] && regExpTest(CUSTOM_ELEMENT$1, tagName);
    };
    const _applyTrustedTypesToAttribute = function _applyTrustedTypesToAttribute2(lcTag, lcName, namespaceURI, value) {
      if (trustedTypesPolicy && typeof trustedTypes === "object" && typeof trustedTypes.getAttributeType === "function" && !namespaceURI) switch (trustedTypes.getAttributeType(lcTag, lcName)) {
        case "TrustedHTML":
          return _createTrustedHTML(value);
        case "TrustedScriptURL":
          return _createTrustedScriptURL(value);
      }
      return value;
    };
    const _setAttributeValue = function _setAttributeValue2(currentNode, name, namespaceURI, value) {
      try {
        if (namespaceURI) currentNode.setAttributeNS(namespaceURI, name, value);
        else currentNode.setAttribute(name, value);
        if (_isClobbered(currentNode)) {
          _forceRemove(currentNode);
          return false;
        }
        return true;
      } catch (_2) {
        _removeAttribute(name, currentNode);
        return false;
      }
    };
    const _isUnsafeAttributeValue = function _isUnsafeAttributeValue2(name, value) {
      if (SAFE_FOR_XML && regExpTest(ATTR_VALUE_BREAKOUT, value)) return true;
      if (SAFE_FOR_TEMPLATES && regExpTest(TMPL_NAME_CHARS, name)) return true;
      return stringToLowerCase(name) === "attributename" && stringIndexOf(value, "href") !== -1;
    };
    const _sanitizeAttributes = function _sanitizeAttributes2(currentNode, root) {
      _executeHooks(hooks.beforeSanitizeAttributes, currentNode, null);
      if (_handleHookDetachedNode(currentNode, root)) return;
      const attributes = _readAttributes(currentNode);
      if (!attributes || _isClobbered(currentNode)) return;
      ALLOWED_ATTR = _forkSharedAllowlist(hooks.uponSanitizeAttribute, ALLOWED_ATTR, DEFAULT_ALLOWED_ATTR, SET_CONFIG_ALLOWED_ATTR);
      const hookEvent = {
        attrName: "",
        attrValue: "",
        keepAttr: true,
        allowedAttributes: ALLOWED_ATTR,
        forceKeepAttr: void 0
      };
      let l3 = attributes.length;
      const lcTag = transformCaseFunc(_readNodeName(currentNode));
      while (l3--) {
        const attr = attributes[l3];
        if (!attr) continue;
        const name = attr.name, namespaceURI = attr.namespaceURI, attrValue = attr.value;
        const lcName = transformCaseFunc(name);
        const initValue = attrValue;
        let value = name === "value" ? initValue : stringTrim(initValue);
        let recreatedNamedProp = false;
        hookEvent.attrName = lcName;
        hookEvent.attrValue = value;
        hookEvent.keepAttr = true;
        hookEvent.forceKeepAttr = void 0;
        _executeHooks(hooks.uponSanitizeAttribute, currentNode, hookEvent);
        value = hookEvent.attrValue;
        if (attr.ownerElement === null && !getAttributeNode(currentNode, name)) continue;
        if (SANITIZE_NAMED_PROPS && (lcName === "id" || lcName === "name") && stringIndexOf(value, SANITIZE_NAMED_PROPS_PREFIX) !== 0) {
          _removeAttribute(name, currentNode, attr);
          value = SANITIZE_NAMED_PROPS_PREFIX + value;
          recreatedNamedProp = true;
        }
        if (_isUnsafeAttributeValue(name, value)) {
          _removeAttribute(name, currentNode, attr);
          continue;
        }
        if (hookEvent.forceKeepAttr) continue;
        if (!hookEvent.keepAttr) {
          _removeAttribute(name, currentNode, attr);
          continue;
        }
        if (!ALLOW_SELF_CLOSE_IN_ATTR && regExpTest(SELF_CLOSING_TAG, value)) {
          _removeAttribute(name, currentNode, attr);
          continue;
        }
        if (SAFE_FOR_TEMPLATES) value = _stripTemplateExpressions(value);
        if (!_isValidAttribute(lcTag, lcName, value)) {
          _removeAttribute(name, currentNode, attr);
          continue;
        }
        value = _applyTrustedTypesToAttribute(lcTag, lcName, namespaceURI, value);
        if (value !== initValue) {
          if (!recreatedNamedProp && !namespaceURI && getAttributeNode(currentNode, name) !== attr) {
            _removeAttribute(name, currentNode, attr);
            recreatedNamedProp = true;
          }
          if (_setAttributeValue(currentNode, name, namespaceURI, value) && recreatedNamedProp) arrayPop(DOMPurify.removed);
        }
      }
      _executeHooks(hooks.afterSanitizeAttributes, currentNode, null);
      _handleHookDetachedNode(currentNode, root);
    };
    const _sanitizeNode = function _sanitizeNode2(node, root) {
      _sanitizeElements(node, root);
      _sanitizeAttributes(node, root);
      if (_isDocumentFragment(node.content)) _sanitizeShadowDOM2(node.content);
    };
    const _sanitizeMirrorCopies = function _sanitizeMirrorCopies2(root) {
      var _root$querySelectorAl4;
      if (!ALLOWED_TAGS.selectedcontent && !extraTagCheck) return;
      const mirrors = (_root$querySelectorAl4 = root.querySelectorAll) === null || _root$querySelectorAl4 === void 0 ? void 0 : _root$querySelectorAl4.call(root, "selectedcontent");
      if (!mirrors || mirrors.length === 0) return;
      arrayForEach(arraySlice(mirrors), (mirror) => {
        const iterator = _createNodeIterator(mirror);
        let node = iterator.nextNode();
        while (node = iterator.nextNode()) _sanitizeNode(node, mirror);
      });
    };
    const _isSanitizedShadowRoot = function _isSanitizedShadowRoot2(shadowRoot) {
      return SANITIZED_SHADOW_ROOTS !== null && setHas(SANITIZED_SHADOW_ROOTS, shadowRoot);
    };
    const _sanitizeShadowDOM2 = function _sanitizeShadowDOM(fragment) {
      if (SANITIZED_SHADOW_ROOTS) setAdd(SANITIZED_SHADOW_ROOTS, fragment);
      let shadowNode = null;
      const shadowIterator = _createNodeIterator(fragment);
      _executeHooks(hooks.beforeSanitizeShadowDOM, fragment, null);
      while (shadowNode = shadowIterator.nextNode()) {
        _executeHooks(hooks.uponSanitizeShadowNode, shadowNode, null);
        _sanitizeNode(shadowNode, fragment);
        if (_readNodeType(shadowNode) === NODE_TYPE.element) {
          const innerSr = getShadowRoot(shadowNode);
          if (_isDocumentFragment(innerSr) && !_isSanitizedShadowRoot(innerSr)) {
            _sanitizeAttachedShadowRoots(innerSr);
            _sanitizeShadowDOM2(innerSr);
          }
        }
      }
      _sanitizeMirrorCopies(fragment);
      if (SAFE_FOR_TEMPLATES) _scrubOwnCharacterData(fragment);
      _executeHooks(hooks.afterSanitizeShadowDOM, fragment, null);
    };
    const _sanitizeAttachedShadowRoots = function _sanitizeAttachedShadowRoots2(root) {
      const stack = [{
        node: root,
        shadow: null
      }];
      while (stack.length > 0) {
        const item = stack.pop();
        if (item.shadow) {
          if (!_isSanitizedShadowRoot(item.shadow)) _sanitizeShadowDOM2(item.shadow);
          continue;
        }
        const node = item.node;
        const isElement = _readNodeType(node) === NODE_TYPE.element;
        let child = getLastChild(node);
        while (child) {
          stack.push({
            node: child,
            shadow: null
          });
          child = getPreviousSibling(child);
        }
        if (isElement) {
          const rootName = getNodeName ? getNodeName(node) : null;
          if (typeof rootName === "string" && transformCaseFunc(rootName) === "template") {
            const content = node.content;
            if (_isDocumentFragment(content)) stack.push({
              node: content,
              shadow: null
            });
          }
          const sr = getShadowRoot(node);
          if (_isDocumentFragment(sr)) stack.push({
            node: null,
            shadow: sr
          }, {
            node: sr,
            shadow: null
          });
        }
      }
    };
    const _sanitize = function _sanitize2(dirty) {
      let cfg = arguments.length > 1 && arguments[1] !== void 0 ? arguments[1] : {};
      let body2 = null;
      let importedNode = null;
      let currentNode = null;
      let returnNode = null;
      if (!dirty) dirty = "";
      if (typeof dirty !== "string" && !_isNode(dirty)) {
        dirty = stringifyValue(dirty);
        if (typeof dirty !== "string") throw typeErrorCreate("dirty is not a string, aborting");
      }
      if (!DOMPurify.isSupported) return dirty;
      if (SET_CONFIG) {
        ALLOWED_TAGS = SET_CONFIG_ALLOWED_TAGS;
        ALLOWED_ATTR = SET_CONFIG_ALLOWED_ATTR;
      } else _parseConfig(cfg);
      ACTIVE_CONFIG = CONFIG;
      DOMPurify.removed = [];
      const inPlace = IN_PLACE && typeof dirty !== "string" && _isNode(dirty);
      let inPlaceNodes = [];
      const outerTracking = inPlaceTree.saveTracking();
      SANITIZED_SHADOW_ROOTS = _isNode(dirty) ? setCreate() : null;
      if (inPlace) {
        inPlaceTree.neutralizePatchLinkage(dirty);
        inPlaceNodes = inPlaceTree.collectLiveNodes(dirty);
        const nn = _readNodeName(dirty);
        if (typeof nn === "string") {
          const tagName = transformCaseFunc(nn);
          let tagAllowed = Boolean(ALLOWED_TAGS[tagName]) && !FORBID_TAGS[tagName];
          if (!tagAllowed && !FORBID_TAGS[tagName]) try {
            tagAllowed = Boolean(extraTagCheck && extraTagCheck(tagName)) || _readNodeType(dirty) === NODE_TYPE.element && _readNamespaceURI(dirty) === HTML_NAMESPACE && _isBasicCustomElement(tagName) && _matchesNameCheck(CUSTOM_ELEMENT_HANDLING.tagNameCheck, tagName);
          } catch (error) {
            inPlaceTree.failClosed(dirty, inPlaceNodes);
            throw error;
          }
          if (!tagAllowed) {
            inPlaceTree.failClosed(dirty, inPlaceNodes);
            throw typeErrorCreate("root node is forbidden and cannot be sanitized in-place");
          }
        }
        if (_isClobbered(dirty)) {
          inPlaceTree.failClosed(dirty, inPlaceNodes);
          throw typeErrorCreate("root node is clobbered and cannot be sanitized in-place");
        }
        inPlaceTree.startTracking();
      } else if (_isNode(dirty)) {
        body2 = _initDocument("<!---->");
        const scratchDocument = body2.ownerDocument;
        importedNode = scratchDocument.importNode(dirty, true);
        const isHtmlElement = importedNode.nodeType === NODE_TYPE.element && _readNamespaceURI(importedNode) === HTML_NAMESPACE;
        if (isHtmlElement && scratchDocument.body && importedNode.nodeName === "BODY") {
          scratchDocument.documentElement.replaceChild(importedNode, scratchDocument.body);
          body2 = importedNode;
        } else if (isHtmlElement && importedNode.nodeName === "HTML") {
          scratchDocument.replaceChild(importedNode, scratchDocument.documentElement);
          body2 = importedNode;
        } else body2.appendChild(importedNode);
        _sanitizeAttachedShadowRoots(body2);
      } else {
        if (!RETURN_DOM && !SAFE_FOR_TEMPLATES && !WHOLE_DOCUMENT && stringIndexOf(dirty, "<") === -1) return _signOutput(dirty);
        body2 = _initDocument(dirty);
        if (!body2) return RETURN_DOM ? null : RETURN_TRUSTED_TYPE ? emptyHTML : "";
      }
      const walkRoot = inPlace ? dirty : body2;
      let mirrorObserver = null;
      try {
        if (inPlace) {
          mirrorObserver = inPlaceTree.observeMirrorTargets(inPlaceNodes);
          _sanitizeAttachedShadowRoots(dirty);
        }
        const nodeIterator = _createNodeIterator(walkRoot);
        while (currentNode = nodeIterator.nextNode()) _sanitizeNode(currentNode, walkRoot);
        if (inPlace) inPlaceTree.sanitizeUnvisitedNodes(dirty, inPlaceNodes);
        else _sanitizeMirrorCopies(body2);
      } catch (error) {
        if (inPlace) inPlaceTree.failClosed(dirty, inPlaceNodes);
        throw error;
      } finally {
        if (mirrorObserver) inPlaceTree.neutralizeMirrorCopies(mirrorObserver);
        inPlaceTree.restoreTracking(outerTracking);
      }
      if (inPlace) {
        if (inPlaceTree.neutralizeDiscarded(dirty, inPlaceNodes)) throw typeErrorCreate("a node selected for removal could not be safely returned; refusing to sanitize in place");
        if (SAFE_FOR_TEMPLATES) _scrubTemplateExpressions2(dirty);
        return dirty;
      }
      if (RETURN_DOM) {
        if (SAFE_FOR_TEMPLATES) _scrubTemplateExpressions2(body2);
        if (RETURN_DOM_FRAGMENT) {
          returnNode = createDocumentFragment.call(body2.ownerDocument);
          while (body2.firstChild) returnNode.appendChild(body2.firstChild);
        } else returnNode = body2;
        if (ALLOWED_ATTR.shadowroot || ALLOWED_ATTR.shadowrootmode) returnNode = importNode.call(originalDocument, returnNode, true);
        return returnNode;
      }
      if (SAFE_FOR_TEMPLATES) _scrubOwnCharacterData(body2);
      let serializedHTML = WHOLE_DOCUMENT ? body2.outerHTML : body2.innerHTML;
      if (WHOLE_DOCUMENT && ALLOWED_TAGS["!doctype"] && body2.ownerDocument && body2.ownerDocument.doctype && body2.ownerDocument.doctype.name && regExpTest(DOCTYPE_NAME, body2.ownerDocument.doctype.name)) serializedHTML = "<!DOCTYPE " + body2.ownerDocument.doctype.name + ">\n" + serializedHTML;
      return _signOutput(serializedHTML);
    };
    DOMPurify.sanitize = function(dirty) {
      let cfg = arguments.length > 1 && arguments[1] !== void 0 ? arguments[1] : {};
      const outerConfig = ACTIVE_CONFIG;
      const outerTags = ALLOWED_TAGS;
      const outerAttr = ALLOWED_ATTR;
      const outerRemoved = DOMPurify.removed;
      const outerShadowRoots = SANITIZED_SHADOW_ROOTS;
      ACTIVE_CONFIG = null;
      try {
        return _sanitize(dirty, cfg);
      } finally {
        ACTIVE_CONFIG = outerConfig;
        SANITIZED_SHADOW_ROOTS = outerShadowRoots;
        if (outerConfig) {
          if (!SET_CONFIG) _parseConfig(outerConfig);
          ALLOWED_TAGS = outerTags;
          ALLOWED_ATTR = outerAttr;
          DOMPurify.removed = outerRemoved;
        }
      }
    };
    DOMPurify.setConfig = function() {
      let cfg = arguments.length > 0 && arguments[0] !== void 0 ? arguments[0] : {};
      _parseConfig(cfg);
      SET_CONFIG = true;
      SET_CONFIG_ALLOWED_TAGS = ALLOWED_TAGS;
      SET_CONFIG_ALLOWED_ATTR = ALLOWED_ATTR;
    };
    DOMPurify.clearConfig = function() {
      CONFIG = null;
      SET_CONFIG = false;
      SET_CONFIG_ALLOWED_TAGS = null;
      SET_CONFIG_ALLOWED_ATTR = null;
      trustedTypesPolicy = defaultTrustedTypesPolicy;
      emptyHTML = "";
    };
    DOMPurify.isValidAttribute = function(tag, attr, value) {
      if (!CONFIG) _parseConfig({});
      const lcTag = transformCaseFunc(tag);
      const lcName = transformCaseFunc(attr);
      if (typeof value === "string" && (_isUnsafeAttributeValue(attr, value) || !ALLOW_SELF_CLOSE_IN_ATTR && regExpTest(SELF_CLOSING_TAG, value))) return false;
      return _isValidAttribute(lcTag, lcName, value);
    };
    DOMPurify.addHook = function(entryPoint, hookFunction) {
      if (typeof hookFunction !== "function") return;
      if (!objectHasOwnProperty(hooks, entryPoint)) return;
      arrayPush(hooks[entryPoint], hookFunction);
    };
    DOMPurify.removeHook = function(entryPoint, hookFunction) {
      if (!objectHasOwnProperty(hooks, entryPoint)) return;
      if (hookFunction !== void 0) {
        const index = arrayLastIndexOf(hooks[entryPoint], hookFunction);
        return index === -1 ? void 0 : arraySplice(hooks[entryPoint], index, 1)[0];
      }
      return arrayPop(hooks[entryPoint]);
    };
    DOMPurify.removeHooks = function(entryPoint) {
      if (!objectHasOwnProperty(hooks, entryPoint)) return;
      hooks[entryPoint] = [];
    };
    DOMPurify.removeAllHooks = function() {
      hooks = _createHooksMap();
    };
    return DOMPurify;
  }
  var purify_default = createDOMPurify();

  // ui/usage.js
  async function mountGuides(phone2 = false, office2 = false) {
    const all = [
      { title: "도우미에게 사용법 묻기", keywords: ["보내기", "질문"], steps: [
        { target: "@agents", text: "에이전트 탭을 누르세요." },
        { target: "@offline", text: "박주임 도우미를 누르세요. 이 대화는 PC 안에서만 처리돼요." },
        { target: "@message", event: "input", text: "메시지를 입력하세요. 예를 들어 ‘그룹은 어떻게 만드나요?’라고 적어 보세요." },
        { target: "@send", text: "보내기 버튼을 누르면 질문과 답변이 실제로 저장돼요.", until: "@sent" }
      ] },
      { title: "파일 보내고 일 맡기기", keywords: ["파일", "첨부", "엑셀", "한글", "문서", "사진", "업로드"], steps: [
        { target: "@agents", text: "에이전트 탭을 누르세요." },
        { target: "@agent", text: "파일을 맡길 AI를 누르세요. 그 AI와의 대화방이 열려요." },
        { target: "@message", event: "input", text: "할 일을 적으세요. 예를 들어 ‘합계를 더해서 엑셀로 만들어 줘’라고 적어 보세요." },
        { target: "@attach", text: "클립을 누르면 파일 고르는 창이 열려요. 끌어다 놓거나 붙여 넣어도 돼요. 고른 뒤 보내면 답장에 결과 파일이 붙어요. 지금은 창에서 취소를 눌러도 괜찮아요." }
      ] },
      { title: "피클·뮤즈에 일정·메일 일 시키기", keywords: ["일정", "메일", "캘린더", "피클", "뮤즈"], steps: [
        { target: "@agents", text: "연결하기 전에도 방법을 알아볼 수 있어요. 에이전트 탭을 누르세요." },
        { target: "@offline", text: "박주임 도우미를 누르세요. 외부로 보내지 않고 연습해요." },
        { target: "@message", event: "input", text: "‘비서에게 일정 맡기는 방법’이라고 적어 보세요." },
        { target: "@send", text: "보내기를 누르면 앱 기능을 골라 일정을 확인하는 방법을 알려 줘요.", until: "@sent" }
      ] },
      { title: "연결된 비서의 앱 기능 고르기", keywords: ["커넥터", "일정", "메일", "캘린더", "드라이브", "피클", "뮤즈", "깃허브"], steps: [
        { target: "@agents", text: "에이전트 탭을 누르세요." },
        { target: "#connected-assistant", text: "연결된 비서를 누르세요. 아직 연결하지 않았다면 먼저 ‘비서 앱 연결’을 이용하세요." },
        { target: "@abilities", text: "입력칸 위의 앱 기능을 누르세요." },
        { target: "@direct-tools", text: "목록 확인으로 비서가 쓸 수 있는 도구를 물어볼 수 있어요. 예약 실행에서 제한되는 도구는 개인 대화를 눌러 보세요." },
        { target: "@close", text: "개인 대화에서는 보낸 뒤 문구를 복사해 비서 앱에 붙여 넣어야 답이 와요. 자동으로 확인할 때는 기본 수신함을 쓰세요. 지금은 닫기를 눌러 마쳐요." }
      ] },
      { title: "대화 내용 검색하기", keywords: ["검색", "찾기"], steps: [
        { target: "@chats", text: "대화 탭을 누르세요." },
        { target: "@room", text: "검색할 대화방을 고르세요." },
        { target: "@find", text: "대화방 위의 돋보기를 누르세요." },
        { target: "@keyword", event: "input", text: "찾을 단어를 입력하면 해당 메시지가 보여요." },
        { target: "@close-find", text: "검색을 닫고 전체 대화로 돌아오세요." }
      ] },
      { title: "1:1 대화 열기", keywords: ["개인", "시작", "에이전트"], steps: [
        { target: "@new", text: "새 대화를 누르세요." },
        { target: "@choose", text: "대화할 에이전트 한 명을 고르세요." },
        { target: "@create", text: "대화 열기를 누르면 실제 대화방이 열려요. 전송은 메시지를 보낼 때 시작돼요.", until: "@created" }
      ] },
      { title: "그룹 대화 만들기", keywords: ["그룹", "단체", "여러 명"], steps: [
        { target: "@new", text: "새 대화를 누르세요." },
        { target: "@choose", text: "첫 번째로 답할 에이전트를 고르세요." },
        { target: "@second", text: "두 번째로 답할 에이전트를 고르세요." },
        { target: "@title", event: "input", text: "그룹 이름을 입력하세요. 예를 들어 ‘아이디어 회의’로 지어 보세요." },
        { target: "@create", text: "누르면 실제 그룹이 만들어져요. 한 명을 지정할 때는 @이름 뒤에 질문을 쓰세요.", until: "@created" }
      ] },
      { title: "대화방 이름 바꾸기와 지우기", keywords: ["이름", "삭제", "지우기", "정리"], steps: [
        { target: "@chats", text: "대화 탭을 누르세요." },
        { target: "@room", text: "바꿀 대화방을 고르세요. PC에서는 목록에서 오른쪽 클릭해도 돼요." },
        { target: "@info", text: "오른쪽 위 대화방 정보를 누르세요." },
        { target: "@close", text: "여기서 이름을 바꾸고 저장하거나, ‘대화방 지우기’로 완전히 지울 수 있어요. 지우면 되돌릴 수 없어요. 지금은 닫기를 눌러 안내를 마치세요." }
      ] },
      { title: "비서가 답하지 않을 때", keywords: ["답장", "응답", "부르기", "대화 모드"], steps: [
        { target: "@agents", text: "에이전트 탭을 누르세요." },
        { target: "@offline", text: "박주임 도우미를 누르세요." },
        { target: "@message", event: "input", text: "‘비서 답장이 없어요’라고 적어 보세요. 비서 앱은 불러야 보러 와서 답해요." },
        { target: "@send", text: "보내기를 누르면 부르는 방법을 알려 드려요. 비서가 있는 대화방에서는 입력칸 위의 ‘부르기’를 누르면 돼요.", until: "@sent" }
      ] },
      { title: "AI 팀 만들기", keywords: ["팀", "역할", "협업", "듀엣", "닷츠"], steps: [
        { target: "@agents", text: "에이전트 탭으로 이동하세요." },
        { target: "@team", text: "팀 만들기를 누르세요." },
        { target: "@team-name", event: "input", text: "팀 이름을 입력하세요. 예를 들어 ‘기획팀’이라고 적어 보세요." },
        { target: "@team-pick", text: "첫 번째 팀원을 고르세요. 고르면 역할을 정할 수 있어요." },
        { target: "@team-pick", text: "두 번째 팀원을 고르세요." },
        { target: "@team-create", text: "누르면 실제 팀 대화방이 만들어져요. 질문은 메시지를 보낼 때 전달돼요.", until: "@created" }
      ] },
      { title: "설치된 에이전트 확인하기", keywords: ["설치", "확인", "연결"], steps: [
        { target: "@agents", text: "에이전트 탭을 열어 주세요." },
        { target: "@rescan", text: "다시 찾기를 눌러 이 PC의 설치 상태를 확인하세요. 로그인 상태는 첫 답변에서 확인할 수 있어요." },
        { target: "@chats", text: "대화 탭으로 돌아가세요." }
      ] },
      { title: "비서 앱 연결 준비하기", keywords: ["피클", "뮤즈", "비서", "초대"], steps: [
        { target: "@agents", text: "에이전트 탭으로 이동하세요." },
        { target: "@assist-list", text: "비서 앱 연결을 누르세요. 피클이나 뮤즈 외에 HTTP 요청이 가능한 다른 비서도 연결할 수 있어요." },
        { target: "@pick-muse", text: "예시로 뮤즈를 골라 보세요. 이 단계에서는 아직 외부에 연결하지 않아요." },
        { target: "@close", text: "실제로 연결할 때는 PC에서 Tailscale에 로그인하고 ‘Tailscale 연결 켜기’를 누르세요. 비서톡 연결 주소가 인터넷에 공개돼요. 연결 문구는 해당 비서의 개인 대화에만 보내세요. 받은 숫자 6자리로 승인하면 돼요. 문구로 안 되면 ‘커넥터 주소로 연결’(MCP)을 고르세요. 지금은 닫기를 눌러요." }
      ] },
      { title: "휴대폰에서 쓰기 준비하기", pc: true, own: true, keywords: ["휴대폰", "핸드폰", "아이폰", "모바일", "QR"], steps: [
        { target: "@settings", text: "톱니바퀴를 눌러 설정을 여세요." },
        { target: "@phone-link", text: "휴대폰에서 쓰기를 누르세요.", until: "@phone-panel" },
        { target: "@close", text: "휴대폰에 Tailscale을 설치하고 PC와 같은 계정으로 로그인한 뒤, 연결 켜기를 누르고 QR 코드를 찍으면 돼요. 지금은 닫기를 눌러 안내를 마치세요." }
      ] },
      { title: "앱 업데이트 확인하기", pc: true, own: true, keywords: ["업데이트", "새 버전", "다운로드"], steps: [
        { target: "@settings", text: "톱니바퀴를 눌러 설정을 여세요." },
        { target: "@app-updates", text: "앱 업데이트를 누르면 현재 버전과 새 버전을 확인할 수 있어요.", until: "@version-info" },
        { target: "@close", text: "새 버전이 있으면 다운로드한 뒤 설치하고 다시 시작할 수 있어요. 지금은 오른쪽 위 닫기를 눌러 안내를 마치세요." }
      ] },
      { title: "내 표시 이름 바꾸기", keywords: ["설정", "이름"], steps: [
        { target: "@settings", text: "톱니바퀴를 눌러 설정을 여세요." },
        { target: "@name", event: "input", text: "대화에 쓸 별명을 입력하세요." },
        { target: "@update", text: "저장을 누르면 내 표시 이름이 변경돼요.", until: "@updated" }
      ] }
    ];
    const guides = all.filter((g2) => !(phone2 && g2.pc) && !(office2 && g2.own)).map(({ pc, own, ...g2 }) => g2);
    await window.Giljebi.mount({ scope: "agent-talk-pc", label: "사용법", ai: false, edit: false, guides });
    const shadow = document.querySelector("[data-giljebi]").shadowRoot;
    const css = document.createElement("style");
    css.textContent = ".bubble{display:none!important}";
    shadow.append(css);
  }

  // abilities.mjs
  var examples = ["일정", "메일", "드라이브", "GitHub", "Notion", "웹 검색", "PPT 만들기", "엑셀 만들기", "문서 작성", "이미지 생성"];

  // ui/talk.js
  var import_qrcode_generator = __toESM(require_qrcode(), 1);
  var $2 = (s) => document.querySelector(s);
  var g = (name) => $2('[data-guide="' + name + '"]');
  var stream = $2("#stream");
  var field = g("message");
  var recipient = g("recipient");
  var dialog = $2("dialog");
  var drafts = /* @__PURE__ */ new Map();
  var approved = /* @__PURE__ */ new Set();
  var sharedTeams = /* @__PURE__ */ new Set();
  var selection = null;
  var connected = (t) => t.peers.map(person).filter((p) => p.assistant && p.active && p.ready);
  var compact = matchMedia("(max-width: 720px)");
  var phone = !!window.talk.phone;
  var office = true;
  var watching = () => phone ? document.visibilityState === "visible" : document.hasFocus();
  var picker = $2("#picker");
  picker.accept = ".txt,.md,.csv,.tsv,.json,.xml,.html,.htm,.log,.srt,.yaml,.yml,.hwp,.hwpx,.pdf,.docx,.xlsx,.pptx,.png,.jpg,.jpeg,.webp,.gif";
  var files = [];
  var state;
  var current;
  var rows = [];
  var more = false;
  var tab = "chats";
  var quote = null;
  var serial = 0;
  var submitting = false;
  var search = "";
  var showHidden = false;
  var carrier = (josa = "") => "Tailscale" + (josa && "을");
  var person = (id) => state.people.find((p) => p.id === id);
  var room = () => state.rooms.find((t) => t.id === current);
  var peer = (t) => person(t.peers[0]);
  var portrait = (t) => t.kind === "direct" && !t.observer ? face(peer(t)) : twins(peer(t), person(t.peers[1]));
  var title = (t) => t.alias || originalTitle(t);
  var originalTitle = (t) => t.observer ? t.peers.map((id) => person(id).name).join(" · ") : t.title;
  var guide = (t) => t.peers.length === 1 && t.peers[0] === state.park;
  var clock = (d) => new Date(d).toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" });
  var day = (d) => new Date(d).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric", weekday: "short" });
  var when = (d) => !d ? "" : day(d) === day(Date.now()) ? clock(d) : new Date(d).toLocaleDateString("ko-KR", { month: "short", day: "numeric" });
  var button = (key, label, ico = "", cls = "btn btn-secondary") => `<button type="button" class="${cls}" data-guide="${key}">${ico ? icon(ico, 17) : ""}${label}</button>`;
  var tool = (key, label, ico) => `<button type="button" data-guide="${key}" aria-label="${label}" title="${label}">${icon(ico, 17)}</button>`;
  var confirmBtn = (key, label, ico) => button(key, label, ico, "btn btn-primary");
  var hint = (text2) => `<p class="hint">${text2}</p>`;
  var input = (id, name, value = "", length = 60) => `<label class="label">${name}<input data-guide="${id}" class="clay-input" type="text" maxlength="${length}" value="${escape(value)}" autocomplete="off"></label>`;
  var size = (n) => n >= 1048576 ? (n / 1048576).toFixed(1) + "MB" : Math.max(1, Math.round(n / 1024)) + "KB";
  var picture = (name) => /\.(png|jpe?g|webp|gif)$/i.test(name);
  function notice(text2) {
    if (dialog.open) $2("#dialog-hint").textContent = text2;
    else window.showToast(text2);
  }
  window.addEventListener("unhandledrejection", (e) => {
    notice(e.reason.message || "잠시 뒤 다시 시도해 주세요.");
  });
  async function api(action, params) {
    const result = await window.talk.request(action, params);
    if (result.error) throw Error(result.error);
    return result.value;
  }
  function theme(dark) {
    document.body.classList.toggle("night-mode", dark);
    const btn = g("theme");
    btn.title = dark ? "낮 모드" : "야간 모드";
    btn.setAttribute("aria-label", btn.title);
    btn.innerHTML = icon(dark ? "Sun" : "Moon");
    localStorage.theme = dark ? "dark" : "light";
  }
  function setTab(mode) {
    tab = mode;
    g("filter").value = "";
    g("filter").placeholder = mode === "chats" ? "대화방 검색" : "에이전트 검색";
    for (const key of ["chats", "agents"]) g(key).setAttribute("aria-pressed", String(mode === key));
    showHidden = false;
    renderList();
  }
  function status(p) {
    if (!p.active) return "연결 해제됨";
    if (p.code === "park") return phone ? "PC에서 실행 중" : "이 PC에서 실행 중";
    if (p.assistant) {
      if (!p.ready) return state.assistants.fixed && state.assistants.phase === "starting" ? "다시 잇는 중" : "다시 연결 필요";
      if (p.code === "pickle" && state.assistants.device === "starting") return "피클 전용 주소를 다시 잇는 중";
      if (p.listening) return "대화 모드 · 바로 답할 수 있어요";
      if (!p.seen) return "승인됨 · 첫 확인 대기";
      return "수신함 확인 " + when(p.seen) + (p.replied ? " · 답장 수신" : "");
    }
    if (p.code === "api") return p.ready ? "로컬 API 사용 중" : "로컬 API 꺼짐";
    return p.ready ? phone ? "PC에 설치됨" : "이 PC에 설치됨" : "설치 필요";
  }
  function renderList() {
    const q2 = g("filter").value.trim().toLowerCase();
    const matches = (name) => name.toLowerCase().includes(q2);
    let out = "";
    if (tab === "chats") {
      const rooms = state.rooms.filter((t) => (t.hidden === showHidden || q2) && matches(title(t))).sort((a, b) => b.pinned - a.pinned || b.seq - a.seq || (b.kind === "group") - (a.kind === "group"));
      out = rooms.map((t) => {
        const info2 = t.errors.length ? "답변을 확인해 주세요" : t.busy ? person(t.busy).name + " 답변 중…" : t.last || (t.kind === "group" ? "참여자 " + (t.peers.length + 1) + "명" : peer(t).description);
        return `<button data-guide="room" data-room="${t.id}" class="line ${t.id === current ? "selected" : ""}" aria-current="${t.id === current}">
        ${portrait(t)}<span class="detail"><strong>${escape(title(t))}${t.pinned ? icon("Pin", 13) : ""}</strong><small>${escape(info2)}</small></span>
        <span class="meta">${when(t.time)}${t.unread && t.id !== current ? "<b>" + t.unread + "</b>" : ""}${t.hidden ? icon("EyeOff", 15) : ""}</span></button>`;
      }).join("");
      if (!out) out = hint("조건에 맞는 대화방이 없어요.");
      if (!q2 && state.rooms.some((t) => t.hidden)) out += button("hidden", showHidden ? "일반 대화 보기" : "숨긴 대화 보기", showHidden ? "Eye" : "EyeOff", "minor");
    } else {
      const first = state.people.find((p) => p.assistant && p.ready && p.active);
      out = state.people.filter((p) => p.id !== state.me && p.active && matches(p.name)).map((p) => `<button class="line" data-guide="${p.id === state.park ? "offline" : "agent"}" data-agent="${p.id}" ${p === first ? 'id="connected-assistant"' : ""}>
       ${face(p)}<span class="detail"><strong>${escape(p.name)}</strong><small>${status(p)}</small></span>${icon("ChevronRight", 16)}</button>`).join("") || hint("일치하는 에이전트가 없어요.");
      out = button("assist-list", twins({ code: "pickle" }, { code: "muse" }) + "<span>비서 앱 연결<small>피클 · 뮤즈 · 듀엣 · 닷츠</small></span>" + icon("Plus", 19), "", "assist-link btn btn-weak") + button("team", twins({ code: "codex" }, { code: "duet" }) + "<span>팀 만들기<small>연결된 AI를 골라 역할 나누기</small></span>" + icon("Plus", 19), "", "assist-link btn btn-weak") + out;
      out += `<div class="list-tools">${button("rescan", "다시 찾기", "RefreshCw", "minor")}${phone ? "" : button("api", "API 연결", "Plug", "minor")}</div>`;
    }
    put($2("#list"), out);
  }
  var put = (el, html2) => {
    if (el.drawn !== html2) el.innerHTML = el.drawn = html2;
  };
  function renderHeader() {
    const t = room(), group = t.kind === "group", p = peer(t);
    const line = t.observer ? "관찰 중 · 읽기 전용" : t.team ? "팀 · " + t.peers.map((i) => person(i).name + (t.team.roles[i] ? "(" + t.team.roles[i] + ")" : "")).join(" · ") : group ? t.peers.map((i) => person(i).name).join(" · ") : status(p);
    put($2("#room"), portrait(t) + `<div class="detail"><h2>${escape(title(t))}</h2><small>${!group && !t.observer ? '<i class="lamp ' + (p.ready ? "on" : "") + '"></i>' : ""}${escape(line)}</small></div>`);
    const to = restoreTo || recipient.value;
    restoreTo = "";
    recipient.hidden = !group;
    if (group) {
      put(recipient, '<option value="">모두에게</option>' + t.peers.filter((i) => person(i).active).map((i) => `<option value="${i}">${escape(person(i).name)}에게</option>`).join(""));
      if ([...recipient.options].some((o) => o.value === to)) recipient.value = to;
    }
    $2("#write").hidden = t.observer || !t.peers.some((i) => person(i).active);
    showSelection();
    field.placeholder = guide(t) ? "박주임에게 사용법을 물어보세요" : group ? "@이름 질문으로 한 명에게 보내기" : p.name + "에게 메시지 보내기";
    put($2("#privacy"), guide(t) ? icon("LockKeyhole", 13) + "이 대화는 PC 안에서만 처리돼요" : t.peers.some((id) => person(id).code !== "api") ? icon("ShieldCheck", 14) + "AI 서비스에 전송 · 개인정보와 이용자 파일 금지" : icon("Plug", 14) + "연결된 프로그램의 받은 편지함으로 전달해요");
    const replied = rows.some((m) => m.sender_id !== state.me);
    const slow = t.waiting.filter((w) => !person(w.id).listening);
    put($2("#feedback"), (slow.length ? `<div class="late"><span>${slow.map((w) => "<strong>" + escape(person(w.id).name) + "</strong>").join(", ")} · ${when(slow[0].since)}에 보낸 질문을 아직 확인하지 않았어요. 비서 앱은 불러야 보러 와요.</span>${button("call-assistants", "부르기", "ArrowRight", "btn btn-weak btn-sm")}</div>` : "") + (t.team && !t.busy && replied && !search ? button("team-sum", "팀 의견 정리하기", "ArrowRight", "minor") : "") + (t.busy ? `<div class="waiting"><i></i>${escape(person(t.busy).name)} 답변 중…</div>` : "") + t.errors.map((e) => `<div>${icon("TriangleAlert", 15)}${escape(person(e.agent).name)} · ${escape(e.message)}</div>`).join(""));
    put(g("send"), icon(t.busy ? "StopCircle" : "SendHorizontal", 22));
    g("send").title = t.busy ? "답변 중단" : "보내기";
    g("send").setAttribute("aria-label", g("send").title);
    g("send").classList.toggle("stopping", !!t.busy);
  }
  function welcome() {
    const t = room();
    if (guide(t)) return `<div class="welcome">${art()}<h2>반가워요, <em>박주임</em>이에요!</h2>
    <p>에이전트를 골라 대화를 시작하거나<br>저에게 비서톡 사용법을 물어보세요.</p>
    <div class="prompts">
      ${promptBtn("start", "1:1 대화하기", "icon-chat")}
      ${promptBtn("team", "팀 만들기", "icon-people")}
      ${button("assistants", twins({ code: "pickle" }, { code: "muse" }) + "비서 앱 연결", "", "btn btn-secondary prompt pair-prompt")}
      ${promptBtn("save", "기록 저장 위치", "icon-folder")}
    </div></div>`;
    const list = t.peers.map((i) => person(i));
    const disabled = list.filter((p) => !p.ready).map((p) => escape(p.name)).join(", ");
    if (!list.some((p) => p.active)) return hint("등록이 해제된 대화방이에요. 기존 기록은 계속 볼 수 있어요.");
    if (list.some((p) => p.assistant)) {
      const off = list.some((p) => p.active && p.assistant && !p.ready);
      const detail = t.team && !off ? "질문을 보내면 PC의 AI가 차례로 답하고, 비서 앱은 수신함을 확인할 때 답해요." + (t.team.share ? "<br>팀원은 서로의 앞선 답을 함께 봐요." : "") : off ? "연결이 끝난 비서가 있어요. 같은 이름으로 다시 연결하면 이 대화가 이어져요." : "비서 앱에 “비서톡 수신함을 확인해 줘”라고 보내세요.<br>자동 확인 주기는 지원하는 비서 앱에서 설정하세요.";
      return `<div class="welcome"><div class="ensemble">${list.slice(0, 4).map((p) => face(p, "big")).join("")}</div>
      <h2>${escape(title(t))}</h2><p>${detail}</p>${button("assistants", off ? "비서 다시 연결" : "연결 상태 보기", "Plug", "btn btn-weak")}</div>`;
    }
    const online = list.some((p) => p.code !== "api");
    const desc = disabled ? disabled + " 연결을 확인해 주세요." : !online ? "연결된 프로그램이 받은 편지함에서 메시지를 확인할 수 있어요." : list.length > 1 ? "모두에게 보내면 표시된 순서대로 답해요.<br>한 명만 지정해도 대화 내용은 그룹에 공유돼요." : "이 PC에서 로그인한 계정으로 답해요.<br>질문과 최근 대화가 해당 AI 서비스로 전송돼요.";
    return `<div class="welcome"><div class="ensemble">${list.slice(0, 4).map((p) => face(p, "big")).join("")}</div>
    <h2>${escape(title(t))}</h2><p>${desc}</p>${disabled ? button("agents", "에이전트 확인", "Bot", "btn btn-weak") : ""}
    ${online && !disabled ? '<div class="prompts">' + (list.every((p) => p.assistant) ? promptBtn("job0", "오늘 일정 보기", "icon-approve") + promptBtn("job1", "받은 메일 요약", "icon-document") : promptBtn("idea0", "아이디어 모으기", "icon-idea") + promptBtn("idea2", "내용 요약하기", "icon-document")) + promptBtn("job2", "PPT 만들기", "icon-people") + promptBtn("ask-file", "파일 맡기기", "icon-folder") + "</div>" : ""}</div>`;
  }
  var promptBtn = (key, name, img) => button(key, image(img) + name, "", "btn btn-secondary prompt");
  var marked = new F({ breaks: true, renderer: {
    html: (t) => escape(t.text),
    link(t) {
      const s = this.parser.parseInline(t.tokens);
      return s === escape(t.href) ? s : s + " (" + escape(t.href) + ")";
    },
    image: (t) => escape((t.text || "그림") + " (" + t.href + ")")
  } });
  var docs = (m) => !m.files ? "" : '<div class="docs">' + m.files.map((f) => `<div class="doc" data-file="${f.id}">${icon(picture(f.name) ? "Image" : "FileText", 19)}<span class="detail"><strong title="${escape(f.name)}">${escape(f.name)}</strong><small>${size(f.size)}</small></span>
  ${phone ? button("file-get", "받기", "Download", "minor") : (/\.(html?|xml)$/i.test(f.name) ? "" : button("file-open", "열기", "", "minor")) + button("file-save", "저장", "Download", "minor")}</div>`).join("") + "</div>";
  async function download(b) {
    b.disabled = true;
    try {
      const { name, type, data } = await api("file-read", { file: b.closest("[data-file]").dataset.file });
      const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type }));
      const a = Object.assign(document.createElement("a"), { href: url, download: name });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 6e4);
    } finally {
      b.disabled = false;
    }
  }
  var read = (file) => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] || "");
    r.onerror = () => reject(Error("파일을 읽지 못했어요."));
    r.readAsDataURL(file);
  });
  function renderFiles() {
    $2("#files").hidden = !files.length;
    put($2("#files"), files.map((f) => `<div class="chip ${f.busy ? "busy" : f.state}" title="${escape(f.why || f.name)}">${icon(f.state === "block" ? "TriangleAlert" : picture(f.name) ? "Image" : "FileText", 16)}<span><strong>${escape(f.name)}</strong><small>${f.busy ? "확인하는 중…" : f.state === "block" ? escape(f.why) : f.state === "ask" ? "보내기 전에 확인해요" : size(f.size)}</small></span>
    <button type="button" data-guide="drop-file" data-key="${f.key}" aria-label="${escape(f.name)} 빼기" title="빼기">${icon("X", 15)}</button></div>`).join(""));
  }
  async function attach(list) {
    const t = room(), mine = files;
    if (t.observer || !t.peers.some((i) => person(i).active)) return;
    if (guide(t)) return notice("박주임 도우미는 파일을 읽지 못해요. 다른 AI와의 대화방에서 붙여 주세요.");
    const picked = [...list];
    if (picked.length + mine.length > 5) notice("파일은 한 번에 5개까지 보낼 수 있어요.");
    await Promise.all(picked.slice(0, Math.max(0, 5 - mine.length)).map(async (file) => {
      if (file.size > 20 * 1048576) return notice(file.name + ": 파일 하나는 20MB까지 보낼 수 있어요.");
      const f = { key: crypto.randomUUID?.() || String(Math.random()), name: file.name || "붙여넣은 그림.png", size: file.size, busy: true };
      mine.push(f);
      renderFiles();
      try {
        Object.assign(f, await api("file-add", { id: t.id, name: f.name, data: await read(file) }), { busy: false });
        if (!mine.includes(f)) await api("file-drop", { file: f.id });
      } catch (e) {
        const i = mine.indexOf(f);
        if (i >= 0) mine.splice(i, 1);
        notice(f.name + ": " + e.message);
      }
      renderFiles();
    }));
  }
  var linked = (html2) => html2.replace(/https:\/\/[^\s<>"'()\[\]가-힣]+/g, (found) => {
    const url = found.replace(/(?:[.,;:!?]|&(?:gt|lt|quot|#39);.*)+$/, "");
    return `<button type="button" class="link" data-guide="open-link" data-url="${url}">${url}</button>` + found.slice(url.length);
  });
  function openLink(url) {
    modal("이 주소를 열까요?", '<p class="address">' + escape(url) + "</p>" + hint("인터넷 브라우저에서 열려요. 아는 주소인지 확인하세요."), confirmBtn("link-ok", "열기", "ArrowRight"), async () => {
      if (phone) window.open(url, "_blank", "noopener");
      else await api("open-link", { url });
      closeModal();
    });
  }
  function body(m) {
    if (m.sender_id === state.me || person(m.sender_id).code === "api" || person(m.sender_id).assistant) return '<div class="text">' + (m.sender_id === state.me ? escape(m.content) : linked(escape(m.content))) + "</div>";
    const html2 = marked.parse(m.content);
    return linked(purify_default.sanitize(html2, { ALLOWED_TAGS: ["p", "br", "strong", "em", "pre", "code", "ul", "ol", "li", "blockquote", "h1", "h2", "h3", "h4", "hr", "table", "tbody", "thead", "th", "td", "tr", "del"], ALLOWED_ATTR: [], ALLOW_DATA_ATTR: false, ALLOW_ARIA_ATTR: false }));
  }
  function renderStream(scroll = false) {
    const top = stream.scrollTop;
    const bottom = stream.scrollHeight - stream.clientHeight - top < 55;
    let date = "";
    let out = more ? button("older", "이전 메시지 더 보기", "ArrowUp", "btn btn-secondary btn-sm more") : "";
    if (search) out += hint(rows.length ? "‘" + escape(search) + "’ 검색 결과" : "일치하는 메시지가 없어요.");
    if (!rows.length && !search) out = welcome();
    const byId = new Map(rows.map((r) => [r.id, r]));
    for (const m of rows) {
      const p = person(m.sender_id), mine = p.id === state.me;
      const ref = byId.get(m.reply_to);
      const to = mine && m.target ? person(m.target) : null;
      const label = day(m.created_at);
      if (date !== label) {
        date = label;
        out += `<div class="date">${label}</div>`;
      }
      out += `<article class="${mine ? "mine" : ""}" data-mid="${m.id}">
      ${mine ? "" : face(p, "small")}
      <div class="item">${mine ? to ? "<strong>@" + escape(to.name) + "</strong>" : "" : "<strong>" + escape(p.name) + "</strong>"}
        <div class="balloon">${ref && (mine || room().kind === "group") ? '<div class="ref">' + escape(ref.content.slice(0, 100)) + "</div>" : ""}${body(m)}${docs(m)}</div>
        ${m.direct && m.pending ? button("call-direct", "개인 대화에서 부르기", "Copy", "minor") : ""}
        <div class="time">${mine ? '<span title="' + (m.pending ? "수신 확인 대기" : "수신 확인") + '">' + icon(m.pending ? "Check" : "CheckCheck", 15) + "</span>" : ""}${clock(m.created_at)}
          ${tool("copy", "복사", "Copy")}${room().observer ? "" : tool("reply", "답장", "Reply")}</div>
      </div></article>`;
    }
    put(stream, out);
    stream.scrollTop = scroll || bottom ? stream.scrollHeight : top;
  }
  var toBottom = false;
  var restoreTo = "";
  async function refresh(scroll = false) {
    if (scroll) toBottom = true;
    const ticket = ++serial;
    const next = await api("state");
    if (ticket !== serial) return;
    state = next;
    if (!room()) current = state.rooms.find(guide).id;
    const t = room();
    const history = await api("history", { id: current, query: search });
    if (ticket !== serial) return;
    const first = history.items[0]?.seq;
    if (first !== void 0 && rows.length && rows[0].seq < first && rows.at(-1).seq >= first) {
      rows = [...rows.filter((m) => m.seq < first), ...history.items];
    } else {
      rows = history.items;
      more = history.more;
    }
    if (t.unread && !search && watching() && (!compact.matches || document.body.classList.contains("opened"))) {
      void api("see", { id: current, seq: t.seq });
      t.unread = 0;
    }
    renderList();
    renderHeader();
    renderStream(toBottom);
    toBottom = false;
  }
  async function openRoom(id) {
    if (current) drafts.set(current, { text: field.value, to: recipient.value, quote, files, selection });
    current = id;
    rows = [];
    localStorage.room = id;
    $2("#finder").hidden = true;
    g("keyword").value = "";
    search = "";
    document.body.classList.add("opened");
    const draft = drafts.get(id);
    selection = draft?.selection || null;
    field.value = draft?.text || "";
    recipient.value = "";
    restoreTo = draft?.to || "";
    setQuote(draft?.quote);
    files = draft?.files || [];
    renderFiles();
    fit();
    await refresh(true);
    if (current !== id) return;
    if (!compact.matches) $2("#list .selected")?.scrollIntoView({ block: "nearest" });
    if (!compact.matches) field.focus();
  }
  var copyText = async (text2) => {
    if (!navigator.clipboard) throw Error("이 화면에서는 복사 버튼을 쓸 수 없어요. 글을 길게 눌러 복사해 주세요.");
    await navigator.clipboard.writeText(text2);
  };
  function setQuote(m) {
    quote = m || null;
    $2("#quote").hidden = !quote;
    $2("#quote").innerHTML = quote ? `<span>${icon("Reply", 16)} ${escape(m.content.slice(0, 95))}</span>${tool("unquote", "답장 취소", "X")}` : "";
  }
  function fit() {
    field.style.height = "auto";
    field.style.height = Math.min(field.scrollHeight, 145) + "px";
  }
  function showSelection() {
    const people = connected(room()), catalog = people.length === 1 && people[0].abilities;
    $2("#toolbox").hidden = !people.length && !selection;
    g("drop-tools").hidden = !selection;
    $2("#chosen-tools").textContent = selection ? (person(selection.who)?.name || "해제된 비서") + (selection.direct ? " · 개인 대화" : "") + " · " + selection.tools.join(" + ") + (selection.fresh ? " · 이번 요청만" : "") : catalog ? "커넥터 " + catalog.connectors.length + "개 · 자체 기능 " + catalog.features.length + "개" : "커넥터와 기능 선택";
  }
  function chooseAbilities(who = selection?.who || recipient.value, direct = !!selection?.direct) {
    const t = room(), people = connected(t);
    const p = people.find((a) => a.id === who) || people[0];
    if (!p) return assistantPanel();
    const info2 = direct ? p.directAbilities : p.abilities, labels = info2 ? [...info2.connectors, ...info2.features] : examples;
    const picked = new Set(selection?.who === p.id && !!selection.direct === direct ? selection.tools.filter((name) => labels.includes(name)) : []);
    const section = (title2, names) => `<div class="tool-section"><strong>${title2}</strong><div class="tool-choices">${names.map((name) => `<button type="button" data-guide="pick-tool" aria-pressed="${picked.has(name)}">${escape(name)}</button>`).join("") || hint("없음")}</div></div>`;
    modal(
      "앱 기능",
      (people.length === 1 ? `<div class="tool-person">${face(p)}<strong>${escape(p.name)}</strong></div>` : `<label class="label">작업을 맡길 비서<select data-guide="tool-person">${people.map((a) => `<option value="${a.id}" ${a === p ? "selected" : ""}>${escape(a.name)}</option>`).join("")}</select></label>`) + `<div class="ways" role="group" aria-label="부르는 방법"><button data-guide="auto-tools" aria-pressed="${!direct}"><strong>기본 수신함</strong><small>예약 또는 대화 모드</small></button><button data-guide="direct-tools" aria-pressed="${direct}"><strong>개인 대화</strong><small>직접 불러서 실행</small></button></div>` + (direct ? hint("보낸 뒤 부르기 문구를 복사해 " + escape(p.name) + " 앱의 개인 대화에 붙여 넣으세요. 예약 확인에서는 이 질문을 건너뛰어요.") : info2?.limited ? hint("예약 실행에 제한이 있어요. 개인 대화에서 사용할 수 있는 기능을 따로 확인해 보세요.") : "") + `<div class="tool-source">${hint(info2 ? when(info2.updated) + "에 비서가 알려 준 목록" : "아직 받은 목록이 없어요.")}${button("ask-abilities", info2 ? "다시 확인" : "목록 확인", "RefreshCw", "minor")}</div>` + (info2 ? section("커넥터", info2.connectors) + section("자체 기능", info2.features) : section("요청 예시 · 사용 여부 미확인", examples)) + hint("최대 6개를 함께 쓸 수 있어요. 실제 사용 범위는 비서 앱의 로그인 상태와 예약 실행 권한에 따라 달라요.") + `<label class="fresh-task"><input type="checkbox" data-guide="fresh-task" ${direct ? "checked disabled" : selection?.fresh ? "checked" : ""}>이전 대화와 파일 제외</label>`,
      confirmBtn("apply-tools", "선택 완료", "Check"),
      () => {
        if (!picked.size) return notice("쓸 기능을 골라 주세요.");
        if (t.id !== current || !person(p.id)?.ready) return notice("대화방과 비서 연결을 다시 확인해 주세요.");
        selection = { who: p.id, tools: [...picked], fresh: g("fresh-task").checked, direct };
        if (t.kind === "group") recipient.value = p.id;
        closeModal();
        showSelection();
        field.focus();
      }
    );
    if (g("tool-person")) g("tool-person").onchange = (e) => chooseAbilities(e.target.value, direct);
    g("auto-tools").onclick = () => chooseAbilities(p.id, false);
    g("direct-tools").onclick = () => chooseAbilities(p.id, true);
    for (const btn of dialog.querySelectorAll("[data-guide=pick-tool]")) btn.onclick = () => {
      const name = btn.textContent;
      if (!picked.delete(name)) {
        if (picked.size >= 6) return notice("한 번에 최대 6개까지 골라 주세요.");
        picked.add(name);
      }
      btn.setAttribute("aria-pressed", String(picked.has(name)));
      notice("");
    };
    g("ask-abilities").onclick = () => modal(
      "기능 목록을 요청할까요?",
      `<p>${escape(p.name)}에게 지금 사용할 수 있는 커넥터와 기능 이름만 물어봐요. 대화 내용과 파일은 함께 보내지 않아요. ${direct ? "다음 화면에서 문구를 복사해 비서 앱 개인 대화에 보내세요." : "비서가 수신함을 확인한 뒤 이 방에 답장이 와요."}</p>`,
      confirmBtn("confirm-abilities", "목록 요청", "SendHorizontal"),
      async () => {
        const seq = await api("send", { id: t.id, target: t.kind === "group" ? p.id : "", approved: [p.id], task: { kind: "discover", direct } });
        closeModal();
        await refresh(true);
        signal("sent");
        if (direct) showDirect(rows.find((m) => m.seq === seq));
      }
    );
  }
  function showDirect(m) {
    if (!m?.pending || !m.direct) return;
    const name = person(m.target || room().peers[0]).name;
    const prompt = "비서톡에서 내가 개인 대화로 지정한 요청 한 건을 지금 확인해 줘. 기존 비서톡 연결로 check_inbox의 request_id에 " + m.id + " 를 넣거나 HTTP 방식이면 기존 인증으로 GET /inbox?request_id=" + m.id + " 를 사용해 줘. 이 앱에서 허용된 도구만 사용하고 전송·공유·변경·삭제는 별도 허락을 받아 줘. 결과는 같은 id로 비서톡에 답장해 줘. 연결 키는 공개하지 마.";
    modal(
      "개인 대화에서 부르기",
      "<p>아래 문구를 " + escape(name) + ` 앱 개인 대화에 보내세요. 질문 내용이나 인증 키가 들어 있지 않아요. 기존 비서톡 연결을 쓸 수 있는 대화에서만 작동해요.</p><textarea class="letter" data-guide="direct-letter" aria-label="부르기 문구" readonly rows="4">${escape(prompt)}</textarea>` + hint("답장이 올 때까지 질문 아래에서 다시 복사할 수 있어요. 요청 번호를 받지 못하는 커넥터는 비서 앱에서 도구 목록을 새로 고치세요."),
      confirmBtn("copy-direct", "문구 복사", "Copy"),
      async () => {
        await copyText(prompt);
        closeModal();
        notice(name + " 앱의 개인 대화에 붙여 넣으세요.");
      }
    );
  }
  async function send() {
    if (submitting) return;
    const t = room();
    if (t.busy) return api("stop", { id: t.id });
    let text2 = field.value.trim();
    const attached = files;
    if (!text2 && !attached.length) {
      field.focus();
      return;
    }
    if (attached.some((f) => f.busy)) return notice("파일을 확인하는 중이에요. 잠시 뒤 보내 주세요.");
    const blocked = attached.find((f) => f.state === "block");
    if (blocked) return notice(blocked.name + ": " + blocked.why);
    if (new TextEncoder().encode(text2).length > 16384) return notice("메시지가 16KB를 넘어요. 나눠서 보내 주세요.");
    let target = recipient.hidden ? "" : recipient.value;
    if (t.kind === "group" && text2.startsWith("@")) {
      const matches = t.peers.map(person).filter((p) => p.active).sort((a, b) => b.name.length - a.name.length);
      const match = matches.find((p) => text2.toLowerCase().startsWith("@" + p.name.toLowerCase()) && /\s/.test(text2[1 + p.name.length] || ""));
      if (!match) return notice("방에 있는 @이름 뒤에 공백과 질문을 적어 주세요.");
      if (target && target !== match.id) return notice("받는 대상과 @이름이 달라요. 한 명을 선택해 주세요.");
      target = match.id;
      text2 = text2.slice(match.name.length + 1).trim();
      if (!text2 && !attached.length || text2.startsWith("@")) return notice("한 명을 지정하거나 모두에게 보내 주세요.");
    }
    if (selection && selection.who !== (t.kind === "group" ? target : t.peers[0])) return notice("선택한 기능과 받는 비서가 달라요. 앱 기능을 다시 선택해 주세요.");
    if (selection?.fresh && quote) return notice("이전 대화를 제외하려면 인용을 취소해 주세요.");
    const selected = (target ? [target] : t.peers).map(person).filter((p) => p.active);
    const ai = selected.filter((p) => !["park", "api"].includes(p.code));
    const missing = ai.filter((p) => !p.ready);
    if (missing.some((p) => p.assistant)) return assistantPanel();
    if (missing.length) return notice("도구 설치 후 에이전트 탭에서 다시 찾아 주세요.");
    const unsure = attached.filter((f) => f.state === "ask" && !f.ok);
    if (unsure.length) return modal(
      "이 파일을 보내도 될까요?",
      `<ul class="checks">${unsure.map((f) => "<li><strong>" + escape(f.name) + "</strong><span>" + escape(f.why) + "</span></li>").join("")}</ul>
    <p>파일은 ${escape([...new Set(selected.map((p) => p.name))].join(", "))} 서비스로 전달돼요. 이용자 이름·연락처·얼굴·상담 내용이 들어 있으면 보내지 마세요.</p>`,
      confirmBtn("files-ok", "확인했어요, 보내기", "SendHorizontal"),
      () => {
        unsure.forEach((f) => {
          f.ok = true;
        });
        closeModal();
        return send();
      }
    );
    const sharing = !!t.team?.share && ai.some((p) => p.assistant) && !sharedTeams.has(t.id);
    if (sharing || ai.some((p) => !approved.has(p.id))) {
      return modal(
        "AI에게 보낼까요?",
        `<div class="ensemble">${ai.map((p) => face(p)).join("")}</div>
      ${ai.some((p) => p.assistant) ? "<p>" + ai.filter((p) => p.assistant).map((p) => escape(p.name)).join(", ") + " 비서에게는 " + carrier("를") + " 통해 이번 질문을 보내요. " + (selection?.fresh ? "이번 요청에는 이전 대화와 파일을 넣지 않아요." : t.team && !t.team.share ? "이 방에서 내가 한 말과 그 비서의 답도 함께 전달해요." : "이어서 답할 수 있게 이 방의 최근 대화(최대 12개)와 파일도 함께 전달해요.") + " 비서가 수신함을 확인해야 답변이 와요." + (attached.length ? " 붙인 파일 " + attached.length + "개도 함께 전달해요." : "") + "</p><p>비서는 그 앱에 연결해 둔 일정·메일 같은 커넥터로 일할 수 있어요. 메일 보내기나 지우기는 먼저 물어보게 해요.</p>" : ""}
      ${ai.some((p) => !p.assistant) ? "<p>" + ai.filter((p) => !p.assistant).map((p) => escape(p.name)).join(", ") + " 서비스에 질문과 최근 대화 최대 12개" + (attached.length || rows.some((m) => m.files) ? ", 최근 파일 최대 5개" : "") + "를 보내요. 사용량이나 요금이 발생할 수 있어요.</p>" : ""}
      <p>이용자의 이름, 연락처, 상담 내용은 보내지 마세요. 앱을 닫을 때까지 선택한 AI에 다시 묻지 않아요.</p>`,
        confirmBtn("approve", "확인하고 전송", "SendHorizontal"),
        () => {
          ai.forEach((p) => approved.add(p.id));
          sharedTeams.add(t.id);
          closeModal();
          return send();
        }
      );
    }
    submitting = true;
    const typed = field.value;
    try {
      const task = selection ? { kind: "use", tools: selection.tools, fresh: selection.fresh, direct: selection.direct } : void 0;
      const seq = await api("send", { id: t.id, text: text2, target, task, replyTo: quote?.id, approved: [...approved], files: attached.map((f) => f.id), filesChecked: attached.every((f) => f.state === "clean" || f.ok) });
      drafts.delete(t.id);
      if (files === attached) {
        files = [];
        renderFiles();
      }
      if (t.id === current) {
        selection = null;
        if (field.value === typed) field.value = "";
        setQuote(null);
        fit();
        g("keyword").value = "";
        search = "";
        $2("#finder").hidden = true;
        signal("sent");
      }
      await refresh(true);
      field.focus();
      if (task?.direct && current === t.id) showDirect(rows.find((m) => m.seq === seq));
    } finally {
      submitting = false;
    }
  }
  function signal(key) {
    const el = document.createElement("span");
    el.className = "success";
    el.dataset.guide = key;
    el.textContent = { sent: "보냈어요", created: "대화를 열었어요", updated: "저장했어요" }[key];
    document.querySelectorAll(".success").forEach((e) => e.remove());
    $2("#shell").append(el);
    setTimeout(() => el.remove(), 1800);
  }
  function modal(name, content, action = "", submit = null) {
    if (dialog.open) dialog.close();
    dialog.innerHTML = `<div class="bar"><h2 id="heading">${name}</h2>${tool("close", "닫기", "X")}</div>
    <div class="inside">${content}</div><div id="dialog-hint" role="status"></div>
    ${action ? '<div class="actions">' + button("close", "취소") + action + "</div>" : ""}`;
    if (submit) {
      const btn = dialog.querySelector(".actions button:last-child");
      btn.onclick = async () => {
        btn.disabled = true;
        try {
          await submit();
        } finally {
          btn.disabled = false;
        }
      };
    }
    dialog.showModal();
  }
  function closeModal() {
    dialog.close();
  }
  function create2(group = false) {
    const available = state.people.filter((p) => p.id !== state.me && p.id !== state.park && p.active);
    const selected = [];
    modal(
      group ? "그룹 만들기" : "새 대화",
      hint("한 명을 고르면 1:1 대화가 열려요. 여러 명을 고르면 그룹을 만들 수 있어요. PC의 AI는 바로 답하고, 비서 앱은 불러야 보러 와서 답해요.") + '<div class="choices">' + available.map((p) => `<button class="line" data-guide="choose" data-pick="${p.id}" aria-pressed="false">${face(p)}<span class="detail"><strong>${escape(p.name)}</strong><small>${status(p)}</small></span><b></b></button>`).join("") + '</div><div id="group-title" hidden>' + input("title", "그룹 이름") + "</div>",
      confirmBtn("create", "대화 열기", "ArrowRight"),
      async () => {
        if (!selected.length) return notice("대화할 에이전트를 골라 주세요.");
        const name = g("title").value.trim();
        if (selected.length > 1 && !name) return notice("그룹 이름을 입력해 주세요.");
        const id = await api("start", { members: selected, title: name });
        closeModal();
        setTab("chats");
        await openRoom(id);
        signal("created");
      }
    );
    function update() {
      dialog.querySelectorAll("[data-pick]").forEach((b) => {
        const index = selected.indexOf(b.dataset.pick);
        b.setAttribute("aria-pressed", String(index >= 0));
        b.querySelector(":scope > b").textContent = index >= 0 ? index + 1 : "";
        b.dataset.guide = index >= 0 ? "chosen" : selected.length === 1 ? "second" : "choose";
      });
      $2("#group-title").hidden = selected.length < 2;
      g("create").textContent = selected.length > 1 ? "그룹 만들기" : "대화 열기";
      g("create").disabled = !selected.length;
    }
    for (const b of dialog.querySelectorAll("[data-pick]")) b.onclick = () => {
      const id = b.dataset.pick, at2 = selected.indexOf(id);
      if (at2 >= 0) selected.splice(at2, 1);
      else selected.push(id);
      update();
    };
    update();
  }
  var teamRoles = ["", "아이디어 내기", "자료 조사", "초안 쓰기", "검토하기", "정리하기"];
  var rolePick = (key, value = "") => `<select data-guide="${key}" class="clay-input" aria-label="역할">${[.../* @__PURE__ */ new Set([...teamRoles, value])].map((r) => `<option value="${escape(r)}" ${r === value ? "selected" : ""}>${escape(r || "역할 없이")}</option>`).join("")}</select>`;
  var shareBox = (on) => `<label class="check"><input type="checkbox" data-guide="team-share" ${on ? "checked" : ""}>팀원끼리 앞선 답 함께 보기</label>`;
  function createTeam() {
    const all = state.people.filter((p) => p.active && p.id !== state.me && p.id !== state.park && p.code !== "api").sort((a, b) => b.ready - a.ready || !!b.assistant - !!a.assistant);
    const picked = [];
    const waiting = all.filter((p) => !p.ready);
    modal(
      "팀 만들기",
      input("team-name", "팀 이름") + '<div class="choices">' + all.filter((p) => p.ready).map((p) => `<div class="teammate"><button class="line" data-guide="team-pick" data-pick="${p.id}" aria-pressed="false">${face(p)}<span class="detail"><strong>${escape(p.name)}</strong><small>${status(p)}</small></span><b></b></button></div>`).join("") + "</div>" + (all.some((p) => p.ready) ? "" : hint("연결된 AI가 없어요. ‘비서 앱 연결’이나 ‘다시 찾기’를 먼저 이용하세요.")) + (waiting.length ? hint("연결하면 고를 수 있어요: " + waiting.map((p) => escape(p.name)).join(", ")) : "") + shareBox(true) + hint("켜면 팀원이 서로의 답을 보고 이어서 의견을 내요. 비서 앱에는 앞선 팀 대화가 " + carrier("를") + " 거쳐 함께 전달돼요."),
      confirmBtn("team-create", "팀 만들기", "ArrowRight"),
      async () => {
        const name = g("team-name").value.trim();
        if (!name) {
          g("team-name").focus();
          return notice("팀 이름을 입력해 주세요.");
        }
        if (picked.length < 2) return notice("팀원을 두 명 이상 골라 주세요.");
        const members = picked.map((id2) => ({ id: id2, role: dialog.querySelector('[data-role="' + id2 + '"] select').value }));
        const id = await api("team-create", { name, members, share: g("team-share").checked });
        closeModal();
        setTab("chats");
        await openRoom(id);
        signal("created");
      }
    );
    for (const b of dialog.querySelectorAll("[data-pick]")) b.onclick = () => {
      const id = b.dataset.pick, at2 = picked.indexOf(id);
      if (at2 >= 0) {
        picked.splice(at2, 1);
        b.parentElement.querySelector("[data-role]").remove();
      } else {
        picked.push(id);
        const d = document.createElement("div");
        d.dataset.role = id;
        d.innerHTML = rolePick("team-role");
        b.after(d);
      }
      dialog.querySelectorAll("[data-pick]").forEach((x2) => {
        const i = picked.indexOf(x2.dataset.pick);
        x2.setAttribute("aria-pressed", String(i >= 0));
        x2.querySelector(":scope > b").textContent = i >= 0 ? i + 1 : "";
        x2.dataset.guide = i >= 0 ? "team-picked" : "team-pick";
      });
    };
  }
  function summarize() {
    selection = null;
    showSelection();
    const t = room(), ready = t.peers.filter((id) => person(id).active && person(id).ready);
    const who = ready.find((id) => /정리/.test(t.team.roles[id] || "")) || ready.find((id) => !person(id).assistant) || ready[0];
    if (!who) return notice("지금 답할 수 있는 팀원이 없어요.");
    recipient.value = who;
    field.value = "지금까지 나온 팀 의견을 공통점, 다른 점, 다음에 할 일로 나눠 정리해 줘.";
    fit();
    field.focus();
  }
  var callOnce = "비서톡 수신함을 확인하고, 1:1 방과 단체방에서 아직 답하지 않은 질문에 하나도 빠짐없이 답장해 줘. 할 수 없는 일이면 할 수 없다고 답장해 줘.";
  var callTalk = "지금부터 10분 동안 비서톡 대화 모드로 있어 줘. 새 질문 확인(check_inbox 또는 GET /inbox)을 25초 기다리기로 계속 반복하고, 1:1 방과 단체방 질문에 빠짐없이 바로 답장한 뒤 다시 기다려 줘. 할 수 없는 일이면 할 수 없다고 답장해 줘. 10분이 지나거나 내가 그만하라고 하면 멈춰 줘.";
  function callAssistants() {
    const t = room(), names = t.peers.map(person).filter((p) => p.active && p.assistant).map((p) => p.name);
    modal("비서 부르기", `<div class="ensemble">${t.peers.map(person).filter((p) => p.assistant).map((p) => face(p)).join("")}</div>
    <p>${escape(names.join(", "))} 앱의 대화창에 아래 문구를 하나씩 붙여 넣으세요.</p>
    <div class="callbox"><strong>대화 모드 (10분)</strong><p>새 글이 오면 바로 답해요. 여러 비서와 이야기할 때 쓰세요. 비서 앱의 사용량이 들어요.</p>${button("copy-call-talk", "대화 모드 문구 복사", "Copy", "btn btn-primary btn-sm")}</div>
    <div class="callbox"><strong>한 번만 확인</strong><p>지금 밀린 질문에만 답해요.</p>${button("copy-call-once", "한 번 확인 문구 복사", "Copy", "btn btn-secondary btn-sm")}</div>` + hint("비서 앱이 예약 확인을 지원하면 주기를 정해 둘 수도 있어요. PC의 Codex, Claude Code 등은 부르지 않아도 바로 답해요."));
    for (const [key, text2] of [["copy-call-talk", callTalk], ["copy-call-once", callOnce]]) g(key).onclick = () => copyText(text2).then(() => notice("복사했어요. 비서 앱 대화창에 붙여 넣으세요."), () => notice("복사하지 못했어요. 비서 앱에 “" + text2 + "”라고 보내세요."));
  }
  var updateState;
  function updateStatus(value) {
    const { phase, version, latest, percent } = value;
    updateState = value;
    const badge = g("settings");
    badge.classList.toggle("has-update", ["available", "ready", "downloading"].includes(phase));
    badge.title = badge.classList.contains("has-update") ? "새 업데이트 · 설정" : "설정";
    if (!$2("#version-info")) return;
    const message = {
      portable: "설치 파일로 설치하면 자동으로 새 버전을 확인해요.",
      idle: "앱을 열 때와 6시간마다 GitHub에서 새 버전을 확인해요.",
      checking: "GitHub에서 새 버전을 확인하고 있어요.",
      available: "새 버전 " + latest + "을 받을 수 있어요.",
      current: "최신 버전을 사용 중이에요.",
      downloading: "새 버전을 받고 있어요. " + percent + "%",
      ready: "버전 " + latest + " 설치 준비를 마쳤어요. 대화 기록은 유지돼요.",
      installing: "설치 후 앱을 다시 열어요.",
      error: "업데이트를 확인하지 못했어요. 연결을 확인하고 다시 시도하거나 GitHub에서 직접 설치해 주세요."
    }[phase];
    const label = { available: "다운로드", ready: "설치하고 다시 시작", error: "다시 확인", checking: "확인 중", downloading: "받는 중", installing: "설치 중" }[phase] || "업데이트 확인";
    $2("#version-info").innerHTML = '<div class="version"><strong>비서톡 ' + escape(version) + "</strong>" + (phase === "portable" ? "" : button("release-action", label, phase === "available" ? "Download" : "RefreshCw", "btn btn-weak btn-sm")) + '</div><p class="hint">' + escape(message) + "</p>" + (phase === "downloading" ? '<progress max="100" value="' + percent + '"></progress>' : "") + button("update-page", "GitHub 설치 파일과 변경 사항", "ArrowRight", "minor");
    if (g("release-action")) g("release-action").disabled = ["checking", "downloading", "installing"].includes(phase);
  }
  function updatePanel() {
    modal("앱 업데이트", '<section id="version-info" aria-live="polite" data-guide="version-info"></section>' + hint("업데이트 확인에는 대화 내용이나 AI 로그인 정보를 보내지 않아요.") + button("return-settings", "설정으로 돌아가기"));
    updateStatus(updateState);
  }
  function settings() {
    modal(
      "설정",
      input("name", "내 표시 이름", person(state.me).name) + '<div class="stack">' + (phone ? "" : (office ? "" : button("phone-link", "휴대폰에서 쓰기", "Smartphone", "option")) + button("folder", "대화 저장 폴더 열기", "FolderOpen", "option") + button("api", "로컬 API 연결", "Plug", "option")) + button("rescan", "설치된 에이전트 다시 찾기", "RefreshCw", "option") + button("assistants", "비서 앱 연결", "Bot", "option") + (phone || office ? "" : button("app-updates", "앱 업데이트", "Download", "option")) + "</div>" + hint(phone ? office ? "대화 기록은 PC에 저장돼요. 휴대폰 연결은 비서실의 ‘설정 → 휴대폰 연결’에서 관리해요." : "대화 기록은 PC에 저장돼요. 이 휴대폰의 연결을 끊으려면 PC의 ‘설정 → 휴대폰에서 쓰기’에서 해제하세요." : "대화 기록은 이 Windows 계정의 SQLite 파일에 저장돼요. 앱을 닫은 뒤 기록 폴더 전체를 복사해 백업하세요.") + hint("비서톡 " + escape(updateState.version) + " · AgentPeerChat 기반 · 박주임디자인"),
      confirmBtn("update", "저장", "Check"),
      async () => {
        await api("rename", { id: state.me, name: g("name").value });
        closeModal();
        await refresh();
        signal("updated");
      }
    );
  }
  var assistants = { pickle: "피클", muse: "뮤즈", duet: "클로드 듀엣", dots: "닷츠", other: "기타" };
  var byConnector = (id) => ["duet", "dots"].includes(id);
  var connectorHelp = {
    duet: "Claude 설정의 ‘커넥터’에서 사용자 지정 커넥터를 추가하고, 주소를 붙여 넣은 뒤 로그인은 ‘없음’으로 고르세요.",
    dots: "ChatGPT 설정에서 사용자 지정 커넥터(MCP)를 추가하고 주소를 붙여 넣으세요. 개발자 모드를 켜야 보일 수 있어요. 닷츠 설정에서 이 커넥터를 쓸 수 있는지 확인하세요.",
    muse: "뮤즈의 사용자 지정 커넥터에 주소는 /mcp 까지만, API 키 칸에는 키만 넣으세요. 인증 방식은 Bearer예요."
  };
  var method = "text";
  var kind = "pickle";
  var nickname = "";
  var panelKey = "";
  var expiration;
  var letter = "";
  async function invited(params) {
    const text2 = await api("assistant-invite", params);
    letter = phone ? text2 : "";
    return text2;
  }
  function assistantPanel() {
    kind = "pickle";
    nickname = assistants[kind];
    method = "text";
    panelKey = "";
    modal("비서 앱 연결", '<section id="assistant-panel"></section>');
    showAssistants();
  }
  function showAssistants() {
    const panel = $2("#assistant-panel");
    if (!panel || !dialog.open) return;
    const { phase, invite, fixed, trouble, device } = state.assistants;
    const online = phase === "online", starting = phase === "starting";
    const guests = state.people.filter((p) => p.assistant && p.active);
    const key = JSON.stringify([phase, trouble, device, invite, guests.map((p) => [p.id, p.ready, !!p.seen, !!p.replied])]);
    if (key === panelKey) return;
    panelKey = key;
    clearTimeout(expiration);
    $2("#dialog-hint").textContent = "";
    const btn = (k2, txt) => button(k2, txt, "", "btn btn-secondary btn-sm");
    const stop = btn("assistant-stop", starting ? "취소" : "연결 끄기");
    const bind = (key2, cb) => {
      const b = panel.querySelector('[data-guide="' + key2 + '"]');
      if (!b) return;
      b.onclick = async () => {
        b.disabled = true;
        try {
          $2("#dialog-hint").textContent = "";
          await cb();
          if (panel.isConnected && dialog.open) {
            await refresh();
            showAssistants();
          }
        } finally {
          b.disabled = false;
        }
      };
    };
    if (invite) {
      const remaining = invite.expires - Date.now();
      expiration = setTimeout(async () => {
        if (panel.isConnected && dialog.open) {
          panelKey = "";
          await refresh();
          showAssistants();
        }
      }, Math.max(300, remaining + 200));
      const name2 = escape(invite.name);
      if (invite.connector) panel.innerHTML = `<div class="status"><strong>${name2} · 주소 ${phone ? "준비" : "복사"} 완료</strong><span>${clock(invite.expires)}까지</span></div>` + (phone && letter ? `<textarea class="letter" data-guide="assistant-letter" data-guide-private readonly rows="3" aria-label="커넥터 주소">${escape(letter)}</textarea>` + confirmBtn("assistant-copy", "주소 복사", "Copy") : "") + `<p>${connectorHelp[invite.kind] || "비서 앱의 사용자 지정 커넥터(MCP) 추가 화면에 주소를 붙여 넣으세요. 로그인은 없음으로 고르세요."}</p>` + (invite.knock ? '<p class="alert">비서 앱이 접속했지만 키가 달랐어요. 아래 ‘키만 복사’로 API 키 칸을 다시 채워 보고, 안 되면 초대를 취소하고 새로 만드세요.</p>' : "") + `<div class="keyrow"><span>API 키 칸이 따로 있으면 주소는 <strong>/mcp</strong>까지만 넣으세요.</span>${btn("assistant-key", "키만 복사")}</div>` + hint("비서 앱이 이 주소로 들어오면 여기에 바로 연결됨으로 표시돼요. <strong>주소가 곧 열쇠</strong>이니 채팅이나 메모에 올리지 마세요.") + btn("assistant-cancel", "초대 취소");
      else panel.innerHTML = `<div class="status"><strong>${name2} · ${invite.claimed ? "승인 대기" : phone ? "문구 준비 완료" : "문구 복사 완료"}</strong><span>${clock(invite.expires)}까지</span></div>` + (invite.claimed ? hint(name2 + " 앱이 알려 준 확인 숫자를 입력하세요. 직접 요청한 경우에만 승인하세요.") + input("assistant-proof", "확인 숫자 6자리", "", 6) + confirmBtn("assistant-approve", "승인하고 대화 열기", "ShieldCheck") : `<p>${name2} 앱의 <strong>개인 대화창</strong>에 붙여 넣고 보내세요. 비서가 요청하면 여기에 확인 숫자 입력란이 열려요.</p>` + (phone && letter ? `<textarea class="letter" data-guide="assistant-letter" data-guide-private readonly rows="4" aria-label="연결 문구">${escape(letter)}</textarea>` + confirmBtn("assistant-copy", "문구 복사", "Copy") : "") + hint("문구는 10분간 한 번만 쓸 수 있어요. HTTP 요청을 실행하고 인증 키를 안전하게 보관할 수 있는 비서가 필요해요.") + (fixed ? `<div class="keyrow"><span><strong>문구로 안 되나요?</strong> 비서가 403 오류가 난다고 하거나 숫자를 알려 주지 못하면 커넥터 주소(MCP)로 연결하세요.</span>${btn("assistant-switch", "커넥터로 바꾸기")}</div>` : hint("문구로 안 되는 비서는 커넥터 주소(MCP)가 필요해요. 커넥터 주소는 고정 연결을 등록한 PC에서 만들 수 있어요."))) + btn("assistant-cancel", "초대 취소");
      bind("assistant-cancel", () => api("assistant-cancel"));
      bind("assistant-switch", async () => {
        const { id, kind: code, name: who } = invite;
        await api("assistant-cancel");
        await invited({ ...id ? { id } : { kind: code, name: who }, method: "connector" });
      });
      const only = panel.querySelector('[data-guide="assistant-key"]');
      if (only) only.onclick = async () => {
        if (phone && !letter) return notice("키를 다시 보여 줄 수 없어요. 초대를 취소하고 새로 만드세요.");
        await (phone ? copyText(letter.split("/").pop()) : api("assistant-key"));
        notice("키만 복사했어요. 비서 앱의 API 키 칸에 붙여 넣으세요.");
      };
      const copy = panel.querySelector('[data-guide="assistant-copy"]');
      if (copy) copy.onclick = () => copyText(letter).then(() => {
        $2("#dialog-hint").textContent = "복사했어요. 비서 앱의 개인 대화창에 붙여 넣으세요.";
      }, () => {
        $2("#dialog-hint").textContent = "위 문구를 길게 눌러 복사해 주세요.";
      });
      if (invite.claimed) {
        const code = g("assistant-proof");
        code.inputMode = "numeric";
        code.focus();
        code.onkeydown = (e) => {
          if (e.key === "Enter") g("assistant-approve").click();
        };
        bind("assistant-approve", async () => {
          if (!/^[0-9]{6}$/.test(code.value)) return notice("숫자 6자리를 입력하세요.");
          const result = await api("assistant-approve", { code: code.value });
          approved.delete(result.id);
          closeModal();
          setTab("chats");
          await openRoom(result.thread);
          notice("승인했어요. 비서 앱에 “비서톡 수신함을 확인해 줘”라고 보내세요.");
        });
      }
      return;
    }
    const pick = Object.entries(assistants).map(([id, name2]) => `<button class="pair-choice" data-guide="pick-${id}" aria-pressed="${kind === id}">${face({ code: id })}${name2}</button>`).join("");
    panel.innerHTML = `<div class="pair-choices">${pick}</div>` + input("assistant-name", "비서 이름", nickname, 28) + (fixed ? `<div class="ways" role="group" aria-label="연결 방식">${[["text", "문구로 연결", "대화창에 붙여 넣기"], ["connector", "커넥터 주소로 연결", "앱 설정에 붙여 넣기"]].map(([id, a, b]) => `<button type="button" data-guide="way-${id}" aria-pressed="${method === id}"><strong>${a}</strong><small>${b}</small></button>`).join("")}</div>` : byConnector(kind) ? hint(assistants[kind] + "은 커넥터 주소로 연결하는 앱이에요. 커넥터 주소는 고정 연결을 등록한 PC에서 만들 수 있어요.") : "") + (starting ? `<div class="status"><div class="waiting"><i></i>비서 연결 준비 중…</div>${stop}</div>` : online ? confirmBtn("assistant-invite", (method === "connector" && fixed ? "커넥터 주소 " : "연결 문구 ") + (phone ? "만들기" : "복사"), "Copy") : confirmBtn("assistant-start", phase === "failed" ? "다시 시도" : "Tailscale 연결 켜기", "Plug")) + (trouble ? hint("연결이 되지 않아 계속 다시 시도하고 있어요. 인터넷 연결을 확인해 주세요.") : "") + (phase === "failed" ? hint("주소를 열지 못했어요. 인터넷과 " + carrier() + " 접속을 확인하세요.") : "") + (online ? hint(method === "connector" && fixed ? "비서 앱의 사용자 지정 커넥터(MCP) 설정에 주소를 한 번 넣으면 계속 이어져요. 자동 답장에는 비서 앱의 예약 확인 기능이 필요해요." : "문구를 비서 앱에 보내고 확인 숫자를 입력하세요. " + (fixed ? "<strong>문구로 안 되면 ‘커넥터 주소로 연결’(MCP)을 쓰세요.</strong> " : "") + "자동 답장에는 비서 앱의 예약 확인 기능이 필요해요.") : hint("Tailscale Funnel을 켜면 비서톡 연결 주소가 인터넷에 공개돼요. 승인된 비서만 자신에게 온 질문을 읽을 수 있어요. 처음에는 PC에서 Tailscale에 로그인하고 연결을 켜세요.")) + guests.map((p, i) => `<div class="paired">${face(p, "small")}<div><strong>${escape(p.name)}</strong><small>${status(p)}</small></div>
      ${p.ready ? btn("visit-" + i, "대화") + (fixed ? btn("reset-" + i, "재발급") : "") : online ? btn("rejoin-" + i, "다시 연결") : ""}
      <button data-guide="unpair-${i}" class="remove" aria-label="${escape(p.name)} 등록 해제" title="등록 해제">${icon("X", 16)}</button></div>`).join("") + (online ? `<div class="status"><span><i class="lamp on"></i>Tailscale 고정 주소 사용 중</span>${stop}</div>` : "") + (online && device ? `<div class="status"><span><i class="lamp${device === "online" ? " on" : ""}"></i>피클 전용 주소 ${device === "online" ? "연결됨" : "다시 잇는 중"}</span></div>` : "");
    const name = g("assistant-name");
    name.oninput = () => {
      nickname = name.value;
    };
    for (const id of Object.keys(assistants)) g("pick-" + id).onclick = () => {
      kind = id;
      for (const k2 of Object.keys(assistants)) g("pick-" + k2).setAttribute("aria-pressed", String(k2 === id));
      name.value = nickname = id === "other" ? "" : assistants[id];
      method = byConnector(id) ? "connector" : "text";
      panelKey = "";
      showAssistants();
      if (!nickname) g("assistant-name").focus();
    };
    for (const id of ["text", "connector"]) if (g("way-" + id)) g("way-" + id).onclick = () => {
      method = id;
      panelKey = "";
      showAssistants();
    };
    const inviteById = (id) => invited({ id, method: fixed && byConnector(person(id).code) ? "connector" : "text" });
    bind("assistant-start", () => api("assistant-start"));
    bind("assistant-stop", async () => {
      if (!guests.some((p) => p.ready)) return api("assistant-stop");
      modal(
        "모든 비서 연결을 끌까요?",
        hint("모든 비서와의 연결을 일시 중지해요. 앱을 다시 열어도 꺼진 채로 있고, 고정 연결을 켜면 다시 이어져요. 영구 해제하려면 이름 옆 ×를 누르세요."),
        confirmBtn("stop-all", "연결 끄기", "Plug"),
        async () => {
          await api("assistant-stop");
          await refresh();
          assistantPanel();
        }
      );
    });
    bind("assistant-invite", () => {
      const existing = guests.find((p) => p.name.toLowerCase() === nickname.trim().toLowerCase());
      if (existing) return notice("아래 등록된 비서에서 대화 또는 다시 연결을 선택하세요.");
      if (!nickname.trim()) return notice("비서 이름을 입력하세요.");
      return invited({ kind, name: nickname.trim(), method: fixed ? method : "text" });
    });
    guests.forEach((p, i) => {
      bind("visit-" + i, async () => {
        const id = await api("start", { members: [p.id] });
        closeModal();
        setTab("chats");
        await openRoom(id);
      });
      bind("rejoin-" + i, () => inviteById(p.id));
      bind("reset-" + i, () => {
        modal(
          "연결 문구를 재발급할까요?",
          hint(escape(p.name) + "의 기존 키를 폐기하고 새 문구를 복사해요. 새로 승인하기 전 질문은 전달하지 않아요."),
          confirmBtn("confirm-reset", "재발급", "Copy"),
          async () => {
            await api("assistant-reset", { id: p.id });
            approved.delete(p.id);
            await inviteById(p.id);
            await refresh();
            assistantPanel();
          }
        );
      });
      bind("unpair-" + i, () => {
        modal(
          "등록을 해제할까요?",
          hint(escape(p.name) + "의 접속 권한을 없애요. 기존 기록은 남지만 같은 대화방에서 다시 연결할 수 없어요."),
          button("remove-guest", "등록 해제", "", "btn btn-danger"),
          async () => {
            await api("assistant-revoke", { id: p.id });
            approved.delete(p.id);
            await refresh();
            assistantPanel();
          }
        );
      });
    });
  }
  function phonePanel() {
    modal("휴대폰에서 쓰기", '<section id="phone-panel" data-guide="phone-panel" aria-live="polite"></section>');
    void showPhone();
  }
  var phoneTimer;
  async function showPhone() {
    const p = await api("phone-status"), panel = $2("#phone-panel");
    if (!panel || !dialog.open) return;
    clearTimeout(phoneTimer);
    const on = p.phase === "on";
    let out = "";
    if (!on) out = hint("휴대폰에 Tailscale 앱을 설치하고 이 PC와 같은 계정으로 로그인하세요. 내 기기끼리만 통하는 주소를 쓰고, 인터넷에는 공개하지 않아요.") + (p.phase === "failed" ? '<p class="alert">' + escape(p.message) + "</p>" : "") + (p.phase === "starting" ? '<div class="waiting"><i></i>주소를 준비하는 중…</div>' : "") + (p.phase === "starting" ? "" : confirmBtn("phone-on", p.phase === "failed" ? "다시 시도" : "휴대폰 연결 켜기", "Smartphone")) + (p.enabled && p.phase !== "starting" ? button("phone-off", "사용 안 함", "", "btn btn-secondary btn-sm") : "");
    else if (p.code) {
      const qr = (0, import_qrcode_generator.default)(0, "M");
      qr.addData(p.url);
      qr.make();
      out = '<div class="qr" role="img" aria-label="휴대폰 연결 QR 코드">' + qr.createSvgTag({ cellSize: 4, margin: 12, scalable: true }) + '</div><p>휴대폰 카메라로 찍어 사파리나 크롬으로 여세요. 숫자를 물으면 아래 8자리를 입력하세요.</p><div class="status"><strong class="digits" data-guide="phone-code">' + p.code.slice(0, 4) + " " + p.code.slice(4) + "</strong><span>" + clock(p.expires) + "까지 한 번</span></div>" + hint("홈 화면에 추가한 앱이 숫자를 다시 물으면 ‘기기 추가’로 새 숫자를 만드세요.");
      phoneTimer = setTimeout(showPhone, Math.max(300, p.expires - Date.now() + 300));
    } else out = '<div class="status"><span><i class="lamp on"></i>휴대폰 연결 켜짐</span>' + button("phone-add", "기기 추가", "Plus", "btn btn-primary btn-sm") + "</div>";
    out += p.devices.map((d, i) => '<div class="paired">' + icon("Smartphone", 21) + "<div><strong>" + escape(d.name) + "</strong><small>" + (d.online ? "지금 사용 중" : when(d.seen) + " 사용") + '</small></div><button class="remove" data-guide="phone-remove-' + i + '" aria-label="' + escape(d.name) + ' 연결 해제">해제</button></div>').join("");
    if (on) out += (p.autostart === null ? "" : '<label class="check"><input type="checkbox" data-guide="phone-auto" ' + (p.autostart ? "checked" : "") + ">PC를 켜면 자동으로 실행하기</label>") + hint("PC가 켜져 있어야 해요. 창을 닫아도 알림 영역에서 계속 실행돼요.") + button("phone-off", "휴대폰 연결 끄기", "", "btn btn-secondary btn-sm");
    panel.innerHTML = out;
    const bind = (key, action) => {
      const b = panel.querySelector('[data-guide="' + key + '"]');
      if (b) b.onclick = async () => {
        b.disabled = true;
        try {
          $2("#dialog-hint").textContent = "";
          await action();
          await showPhone();
        } finally {
          b.disabled = false;
        }
      };
    };
    bind("phone-on", () => api("phone-start"));
    bind("phone-off", () => api("phone-stop"));
    bind("phone-add", () => api("phone-code"));
    p.devices.forEach((d, i) => bind("phone-remove-" + i, () => api("phone-revoke", { id: d.id })));
    const auto = g("phone-auto");
    if (auto) auto.onchange = () => api("phone-autostart", { enable: auto.checked });
  }
  function connection() {
    const running = !!state.bridge;
    const external = state.people.filter((p) => p.code === "api" && p.active);
    modal("로컬 API 연결", `<p>같은 PC의 프로그램과 AgentPeerChat 메시지를 주고받아요. 앱을 다시 열면 연결은 꺼져 있어요.</p>
    <div class="status">${running ? escape(state.bridge) : "연결 꺼짐"}${button("toggle", running ? "끄기" : "켜기", "Plug", "btn btn-weak btn-sm")}</div>` + (running ? input("api-name", "연결할 프로그램 이름", "", 40) + button("register", "등록하고 키 복사", "Copy", "btn btn-secondary btn-sm") + hint("키는 한 번만 복사돼요. 신뢰하는 프로그램의 환경 변수에 넣으세요. 채팅이나 소스 코드에 붙여 넣지 마세요.") : "") + external.map((p) => `<div class="status"><span>${escape(p.name)}</span><button class="remove" data-guide="revoke" data-revoke="${p.id}">키 폐기</button></div>`).join(""));
    for (const b of dialog.querySelectorAll("[data-revoke]")) b.onclick = () => {
      const id = b.dataset.revoke;
      modal(
        "키를 폐기할까요?",
        hint(escape(person(id).name) + "의 연결이 영구 해제돼요. 기존 대화는 유지돼요."),
        button("yes", "키 폐기", "", "btn btn-danger"),
        async () => {
          await api("revoke", { id });
          await refresh();
          connection();
        }
      );
    };
  }
  function info() {
    const t = room();
    const names = t.peers.map((id) => "<div>" + face(person(id), "small") + escape(person(id).name) + (t.team ? rolePick("team-role", t.team.roles[id] || "") : "") + "</div>").join("");
    modal(
      t.team ? "팀 정보" : "대화방 정보",
      `<div class="members ${t.team ? "team" : ""}">${names}</div>` + (t.team ? shareBox(t.team.share) : "") + input("rename", t.team ? "팀 이름" : t.kind === "group" && !t.observer ? "그룹 이름" : "대화방 이름", title(t)) + (t.kind === "group" && !t.observer ? "" : hint("이 방에서만 쓰는 이름이에요. 비우면 ‘" + escape(originalTitle(t)) + "’(으)로 돌아가요.")) + '<div class="stack">' + button("pin", t.pinned ? "상단 고정 해제" : "상단에 고정", t.pinned ? "PinOff" : "Pin", "option") + (phone ? "" : button("export", "대화 내용 저장 (.txt)", "Download", "option")) + (guide(t) ? "" : button("hide", t.hidden ? "목록에 다시 표시" : "대화 숨기기", t.hidden ? "Eye" : "EyeOff", "option")) + button("delete-room", t.builtin ? "대화 내용 지우기" : "대화방 지우기", "Trash2", "option danger") + "</div>" + hint(guide(t) ? "박주임 도우미는 정해진 사용 질문에 PC 안에서 답해요." : "확인 표시 한 개는 보냄, 두 개는 모든 수신자의 처리 확인을 뜻해요."),
      confirmBtn("rename-room", t.team ? "저장" : "이름 저장", "Check"),
      async () => {
        if (t.team) {
          const picks = dialog.querySelectorAll(".members select");
          await api("team-update", { id: t.id, members: t.peers.map((id, i) => ({ id, role: picks[i].value })), share: g("team-share").checked });
        }
        const name = g("rename").value;
        await api("rename-room", { id: t.id, name: t.kind === "direct" && name.trim() === originalTitle(t) ? "" : name });
        closeModal();
        await refresh();
        signal("updated");
      }
    );
  }
  function removeRoom() {
    const t = room(), name = escape(title(t));
    modal(
      t.builtin ? "대화 내용을 지울까요?" : "대화방을 지울까요?",
      `<p>‘<strong>${name}</strong>’의 메시지를 모두 지워요. <strong>되돌릴 수 없어요.</strong></p>` + hint((t.builtin ? guide(t) ? "박주임 도우미 방은 비운 채로 남아요. " : "이 방은 목록에서 숨겨지고, 새 대화에서 다시 고르면 빈 방으로 열려요. " : "") + (t.peers.some((id) => person(id).assistant) ? "비서 등록은 그대로예요. 비서 앱에 이미 전달된 내용은 그 앱에 남아 있을 수 있어요. " : "") + (phone ? "" : "필요하면 먼저 ‘대화 내용 저장’을 이용하세요.")),
      button("confirm-delete", t.builtin ? "내용 지우기" : "대화방 지우기", "Trash2", "btn btn-danger"),
      async () => {
        await api("delete-room", { id: t.id });
        drafts.delete(t.id);
        sharedTeams.delete(t.id);
        closeModal();
        setTab("chats");
        if (!guide(t)) {
          current = "";
          await openRoom(state.rooms.find(guide).id);
          if (compact.matches) document.body.classList.remove("opened");
        } else {
          rows = [];
          await refresh(true);
        }
        notice(t.builtin ? "대화 내용을 지웠어요." : "대화방을 지웠어요.");
      }
    );
  }
  function showFind(open = true) {
    $2("#finder").hidden = !open;
    if (open) g("keyword").focus();
    else {
      g("keyword").value = "";
      search = "";
      rows = [];
      void refresh(true);
    }
  }
  async function act(b) {
    const key = b.dataset.guide;
    if (key === "new") create2();
    if (key === "team") createTeam();
    if (key === "abilities") chooseAbilities();
    if (key === "call-direct") showDirect(rows.find((m) => m.id === b.closest("article").dataset.mid));
    if (key === "drop-tools") {
      selection = null;
      showSelection();
      field.focus();
    }
    if (key === "call-assistants") callAssistants();
    if (key === "team-sum") summarize();
    if (key === "start") create2();
    if (key === "save") {
      field.value = "대화 기록은 어디에 저장되나요?";
      await send();
    }
    if (key.startsWith("job")) {
      field.value = ["오늘과 내일 일정을 알려 줘.", "오늘 받은 메일 중 답장이 필요한 것만 골라 요약해 줘.", "다음 내용으로 발표자료(PPT)를 만들어 줘.\n"][Number(key.slice(-1))];
      field.focus();
      fit();
    }
    if (key === "attach" || key === "ask-file") picker.click();
    if (key === "drop-file") {
      const f = files.find((f2) => f2.key === b.dataset.key);
      files = files.filter((x2) => x2 !== f);
      renderFiles();
      field.focus();
      if (f?.id) await api("file-drop", { file: f.id });
    }
    if (key === "file-open") await api("file-open", { file: b.closest("[data-file]").dataset.file });
    if (key === "file-save" && await api("file-save", { file: b.closest("[data-file]").dataset.file })) notice("파일을 저장했어요.");
    if (key === "file-get") await download(b);
    if (key === "open-link") openLink(b.dataset.url);
    if (key.startsWith("idea")) {
      field.value = ["다음 주제에 대한 아이디어를 3개 제안해 주세요.\n", "다음 코드의 오류와 개선할 점을 알려 주세요.\n", "다음 내용을 세 문장으로 요약해 주세요.\n"][Number(key.slice(-1))];
      field.focus();
      fit();
    }
    if (key === "chats" || key === "agents") {
      setTab(key);
      document.body.classList.remove("opened");
      if (key === "agents" && b.closest("#stream")) await api("rescan").then(() => refresh());
    }
    if (key === "back") {
      document.body.classList.remove("opened");
      await refresh();
    }
    if (key === "room") await openRoom(b.dataset.room);
    if (key === "assistants" || key === "assist-list") return assistantPanel();
    if (key === "agent" || key === "offline") {
      const p = person(b.dataset.agent);
      if (p?.assistant && !p.ready) return assistantPanel();
      const id = await api("start", { members: [b.dataset.agent] });
      setTab("chats");
      await openRoom(id);
    }
    if (key === "hidden") {
      showHidden = !showHidden;
      renderList();
    }
    if (key === "find") showFind($2("#finder").hidden);
    if (key === "close-find") showFind(false);
    if (key === "send") await send();
    if (key === "settings" || key === "return-settings") settings();
    if (key === "app-updates") updatePanel();
    if (key === "phone-link") phonePanel();
    if (key === "release-action") {
      const op = { available: "download", ready: "install" }[updateState.phase] || "check";
      b.disabled = true;
      try {
        updateStatus(await api("update-" + op));
      } finally {
        b.disabled = false;
      }
    }
    if (key === "update-page") await api("update-page");
    if (key === "info") info();
    if (key === "delete-room") removeRoom();
    if (key === "theme") theme(localStorage.theme !== "dark");
    if (key === "help") {
      g("filter").value = "";
      renderList();
      window.Giljebi.active.open();
    }
    if (key === "api") connection();
    if (key === "toggle") {
      await api("bridge", { enable: !state.bridge });
      await refresh();
      connection();
    }
    if (key === "register") {
      b.disabled = true;
      try {
        await api("register", { name: g("api-name").value });
        await refresh();
        connection();
        notice("키를 복사했어요. 60초 안에 환경 변수에 붙여 넣으세요.");
      } finally {
        b.disabled = false;
      }
    }
    if (key === "folder") await api("folder");
    if (key === "rescan") {
      await api("rescan");
      await refresh();
      notice("설치 상태를 확인했어요.");
    }
    if (key === "close") closeModal();
    if (key === "export" && await api("export", { id: current })) notice("대화 내용을 저장했어요.");
    if (key === "pin" || key === "hide") {
      const hide = key === "hide" && !room().hidden;
      await api("modify", { id: current, action: key === "pin" ? "pinned" : "hidden" });
      closeModal();
      setTab("chats");
      if (hide) await openRoom(state.rooms.find(guide).id);
      else await refresh();
    }
    if (key === "older") {
      const id = current, term = search;
      const page = await api("history", { id, before: rows[0].seq, query: term });
      if (id !== current || search !== term) return;
      const before = stream.scrollHeight;
      more = page.more;
      rows = page.items.concat(rows);
      renderStream();
      stream.scrollTop = stream.scrollHeight - before;
    }
    if (key === "copy" || key === "reply") {
      const m = rows.find((r) => r.id === b.closest("article").dataset.mid);
      if (key === "copy") {
        await copyText(m.content);
        notice("메시지를 복사했어요.");
      } else {
        setQuote(m);
        field.focus();
      }
    }
    if (key === "unquote") {
      setQuote(null);
      field.focus();
    }
  }
  async function init() {
    document.querySelectorAll("[data-i]").forEach((i) => i.outerHTML = icon(i.dataset.i));
    theme(localStorage.theme === "dark");
    if (office && !phone) {
      g("theme").hidden = true;
      window.talk.onTheme(theme);
    }
    window.talk.onUpdate((value) => {
      if (value.phase !== updateState?.phase && !dialog.open) {
        if (value.phase === "available") notice("새 버전이 있어요. 설정에서 앱 업데이트를 열어 주세요.");
        if (value.phase === "ready") notice("업데이트 준비가 끝났어요. 설정에서 설치할 수 있어요.");
      }
      updateStatus(value);
    });
    updateStatus(await api("update-status"));
    state = await api("state");
    current = state.rooms.find((t) => t.id === localStorage.room && !t.hidden)?.id || state.rooms.find(guide).id;
    await refresh(true);
    document.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-guide]");
      if (b && !b.disabled && !b.onclick) void act(b);
    });
    field.oninput = fit;
    recipient.onchange = () => {
      if (selection && selection.who !== recipient.value) notice("선택한 기능을 쓸 비서를 다시 고르거나 기능 선택을 취소해 주세요.");
    };
    field.onkeydown = (e) => {
      if (!phone && e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        if (!room().busy) void send();
      }
    };
    g("filter").oninput = renderList;
    picker.onchange = () => {
      const list = [...picker.files];
      picker.value = "";
      void attach(list);
    };
    field.addEventListener("paste", (e) => {
      const list = e.clipboardData?.files;
      if (list?.length) {
        e.preventDefault();
        void attach(list);
      }
    });
    const carries = (e) => [...e.dataTransfer?.types || []].includes("Files");
    document.addEventListener("dragover", (e) => {
      if (carries(e)) {
        e.preventDefault();
        $2("#write").classList.add("dropping");
      }
    });
    document.addEventListener("dragleave", (e) => {
      if (!e.relatedTarget) $2("#write").classList.remove("dropping");
    });
    document.addEventListener("drop", (e) => {
      if (!carries(e)) return;
      e.preventDefault();
      $2("#write").classList.remove("dropping");
      if (!dialog.open) void attach(e.dataTransfer.files);
    });
    $2("#list").addEventListener("contextmenu", (e) => {
      const b = e.target.closest("[data-room]");
      if (!b) return;
      e.preventDefault();
      void openRoom(b.dataset.room).then(info);
    });
    g("keyword").oninput = (e) => {
      search = e.target.value.trim();
      rows = [];
      void refresh(true);
    };
    document.addEventListener("keydown", (e) => {
      if (dialog.open) return;
      if (e.ctrlKey && e.key === "n") {
        e.preventDefault();
        create2();
      }
      if (e.ctrlKey && e.key === "f") {
        e.preventDefault();
        showFind();
      }
      if (e.key === "Escape") {
        if (!$2("#finder").hidden) showFind(false);
        else if (quote) setQuote(null);
        else document.body.classList.remove("opened");
      }
    });
    let timer;
    window.talk.onChange(() => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const waiting = state.assistants.invite;
        await refresh();
        const joined = waiting?.connector && !state.assistants.invite && state.people.find((p) => p.assistant && p.active && p.ready && (p.id === waiting.id || p.name === waiting.name));
        if (joined) notice(joined.name + " 연결됐어요. 비서 앱에 “커넥터로 새 질문을 확인하고 답해 줘. 매시간 확인해 줘”라고 보내세요.");
        if (dialog.open && $2("#assistant-panel")) await showAssistants();
        else if (state.assistants.invite?.claimed) notice("비서 앱에서 요청이 왔어요. 비서 앱 연결을 열어 승인해 주세요.");
      }, 85);
    });
    window.talk.onPhone(() => {
      if (dialog.open && $2("#phone-panel")) void showPhone();
    });
    window.addEventListener("focus", () => {
      if (room()?.unread) void refresh();
    });
    await mountGuides(phone, office);
  }
  init().catch((e) => {
    console.error(e);
    stream.textContent = "화면을 열지 못했어요. " + e.message;
  });
})();
