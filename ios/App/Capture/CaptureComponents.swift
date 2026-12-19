import AtlasCore
import PhotosUI
import SwiftUI
import UIKit

enum CaptureField: Hashable {
    case latitude, longitude, target, note
}

/// Keeps the Capture screen's scroll content out of the parent navigation builder so SwiftUI
/// resolves each card independently instead of inferring one large nested view expression.
struct CaptureCardsStack: View {
    @ObservedObject var model: CaptureViewModel
    @Binding var photosItem: PhotosPickerItem?
    let selectionError: String?
    let dynamicTypeSize: DynamicTypeSize
    var focusedField: FocusState<CaptureField?>.Binding
    let onCamera: () -> Void
    let identify: () -> Void

    private var removePhoto: (() -> Void)? {
        guard model.selectedImage != nil else { return nil }
        return { model.clearSelection() }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            AtlasPageHeader(title: "Capture", eyebrow: "YOUR OBSERVATION",
                            subtitle: "Save a sky photo with its time and place.")

            CapturePhotoCard(
                image: model.selectedImage,
                photosItem: $photosItem,
                selectionError: selectionError,
                onCamera: onCamera,
                onRemove: removePhoto
            )
            .accessibilityIdentifier("capture-photo-card")

            CaptureMetadataCard(
                exif: model.exif,
                manualDate: $model.manualDate,
                latitude: $model.manualLatitude,
                longitude: $model.manualLongitude,
                dynamicTypeSize: dynamicTypeSize,
                focusedField: focusedField
            )
            .id("capture-location")

            CaptureIdentificationCard(
                result: model.photoIDResult,
                attachResult: $model.attachPhotoIDResult,
                identify: identify,
                uploadError: model.uploadError
            )

            CaptureObservationCard(
                target: $model.targetName,
                note: $model.note,
                focusedField: focusedField
            )
            .id("capture-note")

            CaptureUploadStatus(model: model)
        }
        .padding(.horizontal, 18)
        .padding(.top, 4)
        .padding(.bottom, 20)
        .frame(maxWidth: 620)
        .frame(maxWidth: .infinity)
    }
}

struct CapturePhotoCard: View {
    let image: UIImage?
    @Binding var photosItem: PhotosPickerItem?
    let selectionError: String?
    let onCamera: () -> Void
    let onRemove: (() -> Void)?

    private var cameraAvailable: Bool { UIImagePickerController.isSourceTypeAvailable(.camera) }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .firstTextBaseline) {
                Kicker(text: image == nil ? "PHOTO" : "SELECTED PHOTO", color: Brand.violet)
                Spacer()
                if image != nil {
                    Text("READY").font(.mono(10)).foregroundStyle(Brand.green)
                }
            }

            if let image {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFit()
                    .frame(maxWidth: .infinity)
                    .frame(height: 228)
                    .background(Brand.surface2, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                    .accessibilityLabel("Selected sky photo preview")
                    .accessibilityAddTraits(.isImage)
            } else {
                HStack(alignment: .center, spacing: 14) {
                    IconTile(symbol: "sparkles", size: 46).accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: 5) {
                        Text("Start with a sky photo")
                            .font(.headline)
                            .foregroundStyle(Brand.ink)
                        Text("Atlas will keep any time and camera details it can read.")
                            .font(.subheadline)
                            .foregroundStyle(Brand.muted)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    Spacer(minLength: 0)
                }
                .frame(minHeight: 104)
            }

            HStack(spacing: 10) {
                if image != nil {
                    PhotosPicker(selection: $photosItem, matching: .images, photoLibrary: .shared(), label: {
                        Label("Choose another", systemImage: "photo.on.rectangle")
                            .frame(maxWidth: .infinity, minHeight: 44)
                            .contentShape(Rectangle())
                    })
                    .buttonStyle(.bordered)
                    .tint(Brand.violet)
                    .accessibilityLabel("Choose a different sky photo from your library")
                }
                Button(action: onCamera) {
                    Label(image == nil ? "Take a photo" : "Camera", systemImage: "camera")
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.bordered)
                .tint(Brand.ink)
                .disabled(!cameraAvailable)
                .accessibilityLabel("Take a sky photo with the camera")
                .accessibilityIdentifier("capture-camera-action")
            }

            if !cameraAvailable {
                Label("Camera unavailable on this device. Choose a photo from your library.", systemImage: "info.circle")
                    .font(.footnote)
                    .foregroundStyle(Brand.muted)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityElement(children: .combine)
            }

            if let selectionError {
                Label(selectionError, systemImage: "exclamationmark.circle.fill")
                    .font(.subheadline)
                    .foregroundStyle(Brand.flagship)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityLabel("Photo selection error: \(selectionError)")
            }

            if let onRemove {
                Button(action: onRemove) {
                    Label("Remove photo", systemImage: "trash")
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(Brand.flagship)
                        .frame(minHeight: 40)
                }
                .accessibilityLabel("Remove selected photo")
            }
        }
        .padding(16)
        .brandCard(radius: 18)
    }
}

struct CaptureMetadataCard: View {
    let exif: PhotoEXIFMetadata?
    @Binding var manualDate: Date
    @Binding var latitude: String
    @Binding var longitude: String
    let dynamicTypeSize: DynamicTypeSize
    var focusedField: FocusState<CaptureField?>.Binding

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            CaptureSectionTitle(title: "Time & place", symbol: "clock")

            if exif == nil {
                Text("No photo details yet. Date and coordinates can be entered here.")
                    .font(.subheadline)
                    .foregroundStyle(Brand.muted)
                    .fixedSize(horizontal: false, vertical: true)
            } else {
                HStack(spacing: 8) {
                    Image(systemName: "checkmark.circle.fill").foregroundStyle(Brand.green)
                    Text("Details read from photo")
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(Brand.ink)
                }
                .accessibilityElement(children: .combine)

                if exif?.timeZoneKnown == false {
                    Label("Photo time zone is unknown. Confirm the time before identifying.", systemImage: "exclamationmark.triangle")
                        .font(.footnote)
                        .foregroundStyle(Brand.amber)
                        .fixedSize(horizontal: false, vertical: true)
                }

                DisclosureGroup {
                    VStack(spacing: 8) {
                        metadataLine("Camera", exif?.cameraLabel ?? "Unknown")
                        metadataLine("Coordinates", coordinates)
                        metadataLine("Heading", exif?.headingDeg.map { "\(Int($0.rounded()))°" } ?? "Not present")
                    }
                    .padding(.top, 10)
                } label: {
                    Text("Photo details")
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(Brand.muted)
                }
                .tint(Brand.violet)
            }

            DatePicker("Capture time", selection: $manualDate, displayedComponents: [.date, .hourAndMinute])
                .datePickerStyle(.compact)
                .font(.body)
                .accessibilityLabel("Capture date and time")

            coordinateFields

            Text("Coordinates are optional for upload and needed for photo identification.")
                .font(.footnote)
                .foregroundStyle(Brand.muted)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(16)
        .brandCard(radius: 18)
    }

    @ViewBuilder private var coordinateFields: some View {
        if dynamicTypeSize.isAccessibilitySize {
            VStack(spacing: 10) {
                coordinateField("Latitude", text: $latitude, field: .latitude)
                coordinateField("Longitude", text: $longitude, field: .longitude)
            }
        } else {
            HStack(spacing: 10) {
                coordinateField("Latitude", text: $latitude, field: .latitude)
                coordinateField("Longitude", text: $longitude, field: .longitude)
            }
        }
    }

    private var coordinates: String {
        guard let lat = exif?.latitude, let lon = exif?.longitude else { return "Not present" }
        return "\(String(format: "%.5f", lat)), \(String(format: "%.5f", lon))"
    }

    private func coordinateField(_ title: String, text: Binding<String>, field: CaptureField) -> some View {
        TextField(title, text: text)
            .keyboardType(.decimalPad)
            .textFieldStyle(.roundedBorder)
            .font(.body)
            .focused(focusedField, equals: field)
            .accessibilityLabel(title)
            .frame(maxWidth: .infinity)
    }

    private func metadataLine(_ title: String, _ value: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
            Text(title).font(.subheadline.weight(.medium)).foregroundStyle(Brand.ink)
            Spacer(minLength: 8)
            Text(value).font(.subheadline).foregroundStyle(Brand.muted).multilineTextAlignment(.trailing)
        }
        .accessibilityElement(children: .combine)
    }
}

struct CaptureIdentificationCard: View {
    let result: SkyPhotoIDResult?
    @Binding var attachResult: Bool
    let identify: () -> Void
    let uploadError: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            CaptureSectionTitle(title: "Identify the sky", symbol: "sparkle.magnifyingglass", trailing: "OPTIONAL")

            Button(action: identify) {
                Label(result == nil ? "Identify objects in photo" : "Identify again", systemImage: "sparkle.magnifyingglass")
                    .font(.body.weight(.semibold))
                    .frame(maxWidth: .infinity, minHeight: 48)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.bordered)
            .tint(Brand.violet)
            .accessibilityLabel("Identify sky objects in this photo")
            .accessibilityHint("Uses the photo time and coordinates. Add coordinates in Time and place if they are missing.")

            Toggle("Attach result summary to upload", isOn: $attachResult)
                .font(.body)
                .tint(Brand.violet)
                .accessibilityLabel("Attach photo identification summary to upload")

            if let result {
                Text(result.summary)
                    .font(.subheadline)
                    .foregroundStyle(Brand.ink)
                    .fixedSize(horizontal: false, vertical: true)
                ForEach(result.objects.prefix(4), id: \.target) { object in
                    HStack(spacing: 12) {
                        Text(object.name).font(.subheadline.weight(.medium)).foregroundStyle(Brand.ink)
                        Spacer(minLength: 8)
                        Text("\(Int(object.altitudeDeg.rounded()))° \(object.compassLabel)")
                            .font(.subheadline).foregroundStyle(Brand.muted)
                    }
                    .padding(.vertical, 3)
                    .accessibilityElement(children: .combine)
                }
            } else {
                Text("Add coordinates in Time & place to identify objects.")
                    .font(.footnote)
                    .foregroundStyle(Brand.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }

            if let uploadError, uploadError.localizedCaseInsensitiveContains("latitude") {
                Label("Add valid latitude and longitude above, then try again.", systemImage: "location.circle")
                    .font(.footnote)
                    .foregroundStyle(Brand.amber)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityElement(children: .combine)
            }
        }
        .padding(16)
        .brandCard(radius: 18)
    }
}

struct CaptureObservationCard: View {
    @Binding var target: String
    @Binding var note: String
    var focusedField: FocusState<CaptureField?>.Binding

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            CaptureSectionTitle(title: "Observation", symbol: "text.alignleft")

            TextField("Target (optional)", text: $target)
                .textFieldStyle(.roundedBorder)
                .font(.body)
                .focused(focusedField, equals: .target)
                .accessibilityLabel("Target name, optional")

            TextField("What did you see? Add a short session note.", text: $note, axis: .vertical)
                .lineLimit(3...6)
                .textFieldStyle(.roundedBorder)
                .font(.body)
                .focused(focusedField, equals: .note)
                .accessibilityLabel("Session note, required for upload")
                .accessibilityHint("Describe what you observed.")
                .accessibilityIdentifier("capture-session-note")
        }
        .padding(16)
        .brandCard(radius: 18)
    }
}

struct CaptureUploadStatus: View {
    @ObservedObject var model: CaptureViewModel

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if !model.uploadStatusLabel.isEmpty, model.uploadError == nil {
                Label(model.uploadStatusLabel, systemImage: model.isBusy ? "arrow.up.circle" : "checkmark.circle")
                    .font(.subheadline)
                    .foregroundStyle(model.uploadError == nil ? Brand.muted : Brand.flagship)
                    .accessibilityElement(children: .combine)
            }

            if let error = model.uploadError, model.selectedImage == nil,
               !error.localizedCaseInsensitiveContains("latitude") {
                Label(error, systemImage: "exclamationmark.circle.fill")
                    .font(.subheadline)
                    .foregroundStyle(Brand.flagship)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityLabel("Capture error: \(error)")
            }

            if model.queuedCount > 0 {
                HStack(spacing: 12) {
                    Label("\(model.queuedCount) pending", systemImage: "tray.full")
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(Brand.ink)
                        .accessibilityLabel("\(model.queuedCount) pending uploads")
                    Spacer(minLength: 8)
                    Button("Retry") { Task { await model.retryPendingUploads() } }
                        .font(.subheadline.weight(.semibold))
                        .tint(Brand.violet)
                        .disabled(model.isBusy)
                        .accessibilityLabel("Retry pending uploads")
                }
            }
        }
        .padding(.horizontal, 2)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct CapturePrimaryActionBar: View {
    @ObservedObject var model: CaptureViewModel
    let isSignedIn: Bool
    @Binding var photosItem: PhotosPickerItem?
    let focusNote: () -> Void

    private var noteMissing: Bool { model.note.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    var body: some View {
        VStack(spacing: 8) {
            if model.selectedImage != nil, !isSignedIn {
                Text("Sign in from Profile to upload this photo.")
                    .font(.footnote)
                    .foregroundStyle(Brand.muted)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .accessibilityHint("Open the Profile tab and sign in before uploading.")
            } else if model.selectedImage != nil, let error = model.uploadError,
                      !error.localizedCaseInsensitiveContains("latitude") {
                Label(error, systemImage: "exclamationmark.circle.fill")
                    .font(.footnote)
                    .foregroundStyle(Brand.flagship)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityLabel("Upload error: \(error)")
            }

            if model.selectedImage != nil, noteMissing, !model.isBusy {
                Button(action: focusNote) {
                    Label("Add a session note to continue", systemImage: "pencil.line")
                        .font(.body.weight(.semibold))
                        .frame(maxWidth: .infinity, minHeight: 52)
                }
                .buttonStyle(.borderedProminent)
                .tint(Brand.violet)
                .accessibilityIdentifier("capture-primary-action")
            } else if model.selectedImage == nil {
                PhotosPicker(selection: $photosItem, matching: .images, photoLibrary: .shared(), label: {
                    Label("Choose a sky photo", systemImage: "photo.on.rectangle.angled")
                        .font(.body.weight(.semibold))
                        .frame(maxWidth: .infinity, minHeight: 52)
                        .contentShape(Rectangle())
                })
                .buttonStyle(.borderedProminent)
                .tint(Brand.violet)
                .accessibilityLabel("Choose a sky photo from your library")
                .accessibilityIdentifier("capture-primary-action")
            } else {
                Button {
                    Task { await model.submitCapture() }
                } label: {
                    Group {
                        if model.isBusy {
                            HStack(spacing: 10) {
                                ProgressView().tint(.white)
                                Text(model.uploadStatusLabel.isEmpty ? "Uploading…" : model.uploadStatusLabel)
                                    .lineLimit(1)
                            }
                        } else {
                            Label("Upload observation", systemImage: "arrow.up.circle.fill")
                        }
                    }
                    .font(.body.weight(.semibold))
                    .frame(maxWidth: .infinity, minHeight: 52)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.borderedProminent)
                .tint(Brand.violet)
                .disabled(model.isBusy)
                .accessibilityLabel(model.isBusy ? "Uploading observation" : "Upload observation")
                .accessibilityHint("Uploads the photo, time, place, and session note.")
                .accessibilityIdentifier("capture-primary-action")
            }
        }
        .padding(.horizontal, 18)
        .padding(.top, 12)
        .padding(.bottom, 8)
        .frame(maxWidth: 620)
        .frame(maxWidth: .infinity)
        .background(Brand.bg.ignoresSafeArea())
        .overlay(alignment: .top) { Rectangle().fill(Brand.line).frame(height: 1) }
    }
}

struct CaptureSectionTitle: View {
    let title: String
    let symbol: String
    var trailing: String? = nil

    var body: some View {
        HStack(spacing: 10) {
            IconTile(symbol: symbol, size: 34)
            Text(title)
                .font(.headline)
                .foregroundStyle(Brand.ink)
                .accessibilityAddTraits(.isHeader)
            Spacer(minLength: 4)
            if let trailing {
                Text(trailing).font(.mono(10)).foregroundStyle(Brand.muted)
            }
        }
    }
}
