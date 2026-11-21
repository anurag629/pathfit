// P11.T10: prints the text macOS's Vision framework reads in each PNG of a directory, one line
// per image: "<file>\t<text>", the text's pieces joined by " | ". Run by tools/video/keyscan.mjs;
// macOS only, with no install.
//
//   swift tools/video/ocr.swift <directory>
import AppKit
import Foundation
import Vision

let dir = URL(fileURLWithPath: CommandLine.arguments[1])
let files = try FileManager.default.contentsOfDirectory(atPath: dir.path)
  .filter { $0.hasSuffix(".png") }
  .sorted()

for file in files {
  guard
    let image = NSImage(contentsOf: dir.appendingPathComponent(file)),
    let cg = image.cgImage(forProposedRect: nil, context: nil, hints: nil)
  else {
    print("\(file)\t")
    continue
  }
  let request = VNRecognizeTextRequest()
  request.recognitionLevel = .accurate
  // A key isn't a word, so no correction toward words.
  request.usesLanguageCorrection = false
  try VNImageRequestHandler(cgImage: cg, options: [:]).perform([request])
  let text = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
  print("\(file)\t\(text.joined(separator: " | "))")
}
