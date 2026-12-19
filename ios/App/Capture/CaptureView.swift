import AtlasCore
import AVFoundation
import PhotosUI
import SwiftUI
import UIKit

struct CaptureView: View {
    let session: SessionStore
    @StateObject private var model: CaptureViewModel
    @State private var photosItem: PhotosPickerItem?
    @State private var showCamera = false
    @State private var showCameraSettings = false
    @State private var photoSelectionError: String?
    @FocusState private var focusedField: CaptureField?
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    init(session: SessionStore) {
        self.session = session
        _model = StateObject(wrappedValue: CaptureViewModel(session: session))
    }

    var body: some View {
        NavigationStack {
            ScrollViewReader { proxy in
                let cards = CaptureCardsStack(
                    model: model,
                    photosItem: $photosItem,
                    selectionError: photoSelectionError,
                    dynamicTypeSize: dynamicTypeSize,
                    focusedField: $focusedField,
                    onCamera: { openCamera() },
                    identify: { identifyPhoto(using: proxy) }
                )
                ScrollView<CaptureCardsStack>(.vertical, content: { cards })
                .scrollDismissesKeyboard(.interactively)
                .background(Brand.bg.ignoresSafeArea())
                .safeAreaInset(edge: .bottom, spacing: 0) {
                    CapturePrimaryActionBar(
                        model: model,
                        isSignedIn: session.userID != nil,
                        photosItem: $photosItem,
                        focusNote: {
                            withAnimation(.easeInOut(duration: 0.2)) { proxy.scrollTo("capture-note", anchor: .center) }
                            focusedField = .note
                        }
                    )
                }
                .sheet(isPresented: $showCamera) {
                    CameraImagePicker(onPicked: { (image: UIImage) in
                        photoSelectionError = nil
                        model.ingestSelectedImage(image, originalData: image.jpegData(compressionQuality: 1))
                    })
                }
                .onChange(of: photosItem) { _, newValue in
                    guard let newValue else { return }
                    Task { await loadPhoto(newValue) }
                }
                .task { model.onAppear() }
            }
            .alert("Camera access is off", isPresented: $showCameraSettings) {
                Button("Open Settings") {
                    guard let url = URL(string: UIApplication.openSettingsURLString) else { return }
                    UIApplication.shared.open(url)
                }
                Button("Cancel", role: .cancel) {}
            } message: {
                Text("Allow camera access in Settings, or choose a photo from your library.")
            }
        }
    }

    private func openCamera() {
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .denied, .restricted:
            showCameraSettings = true
        default:
            showCamera = true
        }
    }

    private func loadPhoto(_ item: PhotosPickerItem) async {
        do {
            guard let data = try await item.loadTransferable(type: Data.self),
                  let image = UIImage(data: data) else {
                photoSelectionError = "Couldn't read that photo. Choose another image from your library."
                return
            }
            photoSelectionError = nil
            model.ingestSelectedImage(image, originalData: data)
        } catch {
            photoSelectionError = "Couldn't read that photo. Choose another image from your library."
        }
    }

    private func identifyPhoto(using proxy: ScrollViewProxy) {
        model.identifyPhotoSky()
        if model.photoIDResult == nil {
            withAnimation(.easeInOut(duration: 0.2)) { proxy.scrollTo("capture-location", anchor: .center) }
            withAnimation(.easeInOut(duration: 0.2)) { focusedField = .latitude }
        }
    }
}
