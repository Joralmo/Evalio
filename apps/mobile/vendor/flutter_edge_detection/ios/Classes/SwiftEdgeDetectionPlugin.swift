import Flutter
import UIKit
import WeScan

public class SwiftEdgeDetectionPlugin: NSObject, FlutterPlugin, UIApplicationDelegate {
    
    public static func register(with registrar: FlutterPluginRegistrar) {
        let channel = FlutterMethodChannel(name: "flutter_edge_detection", binaryMessenger: registrar.messenger())
        let instance = SwiftEdgeDetectionPlugin()
        registrar.addMethodCallDelegate(instance, channel: channel)
        registrar.addApplicationDelegate(instance)
    }
    
    public func handle(_ call: FlutterMethodCall, result: @escaping FlutterResult) {
        let args = call.arguments as! Dictionary<String, Any>
        let saveTo = args["save_to"] as! String
        let canUseGallery = args["can_use_gallery"] as? Bool ?? false

        DispatchQueue.main.async {
            guard let viewController = self.topViewController() else {
                result(
                    FlutterError(
                        code: "NO_VIEW_CONTROLLER",
                        message: "No fue posible abrir el escáner en este momento.",
                        details: nil
                    )
                )
                return
            }

            if call.method == "edge_detect" {
                let destinationViewController = HomeViewController()
                destinationViewController.setParams(saveTo: saveTo, canUseGallery: canUseGallery)
                destinationViewController._result = result
                destinationViewController.modalPresentationStyle = .fullScreen
                viewController.present(destinationViewController, animated: true, completion: nil)
                return
            }

            if call.method == "edge_detect_gallery" {
                let destinationViewController = ScanPhotoViewController()
                destinationViewController._result = result
                destinationViewController.saveTo = saveTo
                destinationViewController.modalPresentationStyle = .fullScreen
                viewController.present(destinationViewController, animated: true, completion: nil)
                return
            }

            result(FlutterMethodNotImplemented)
        }
    }

    private func topViewController(
        from rootViewController: UIViewController? = SwiftEdgeDetectionPlugin.activeRootViewController()
    ) -> UIViewController? {
        if let navigationController = rootViewController as? UINavigationController {
            return topViewController(from: navigationController.visibleViewController)
        }

        if let tabBarController = rootViewController as? UITabBarController {
            return topViewController(from: tabBarController.selectedViewController)
        }

        if let presentedViewController = rootViewController?.presentedViewController {
            return topViewController(from: presentedViewController)
        }

        return rootViewController
    }

    private static func activeRootViewController() -> UIViewController? {
        if #available(iOS 13.0, *) {
            let foregroundScene = UIApplication.shared.connectedScenes
                .compactMap { $0 as? UIWindowScene }
                .first { $0.activationState == .foregroundActive }

            let window = foregroundScene?.windows.first { $0.isKeyWindow }
                ?? foregroundScene?.windows.first

            return window?.rootViewController
        }

        return UIApplication.shared.keyWindow?.rootViewController
    }
}
