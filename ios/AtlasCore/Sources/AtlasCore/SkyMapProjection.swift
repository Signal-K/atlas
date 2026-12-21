import Foundation

/// Unit-disc projection for a complete celestial sphere. The horizon is a curved
/// ring in the selected view; the antipode maps to the rim (the nadir when centred at zenith).
public enum SkyMapProjection {
    public static func point(_ position: HorizontalPosition, centeredAt center: HorizontalPosition) -> (x: Double, y: Double) {
        let vector = unit(altitude: position.altitudeDeg, azimuth: position.azimuthDeg)
        let origin = unit(altitude: center.altitudeDeg, azimuth: center.azimuthDeg)
        let dot = max(-1, min(1, origin.x * vector.x + origin.y * vector.y + origin.z * vector.z))
        let angle = acos(dot)
        if angle < 1e-10 { return (0, 0) }

        var up = subtract((0, 0, 1), scale: origin, by: origin.z)
        if length(up) < 1e-8 { up = subtract((0, 1, 0), scale: origin, by: origin.y) }
        up = normalized(up)
        let right = normalized(cross(up, origin))
        let tangent = subtract(vector, scale: origin, by: dot)
        if length(tangent) < 1e-8 { return (1, 0) }
        let direction = normalized(tangent)
        let x = direction.x * right.x + direction.y * right.y + direction.z * right.z
        let y = -(direction.x * up.x + direction.y * up.y + direction.z * up.z)
        return (x * angle / .pi, y * angle / .pi)
    }

    private static func unit(altitude: Double, azimuth: Double) -> (x: Double, y: Double, z: Double) {
        let a = altitude * .pi / 180, z = azimuth * .pi / 180
        return (cos(a) * sin(z), cos(a) * cos(z), sin(a))
    }
    private static func dot(_ a: (x: Double, y: Double, z: Double), _ b: (x: Double, y: Double, z: Double)) -> Double { a.x*b.x + a.y*b.y + a.z*b.z }
    private static func cross(_ a: (x: Double, y: Double, z: Double), _ b: (x: Double, y: Double, z: Double)) -> (x: Double, y: Double, z: Double) { (a.y*b.z-a.z*b.y, a.z*b.x-a.x*b.z, a.x*b.y-a.y*b.x) }
    private static func length(_ a: (x: Double, y: Double, z: Double)) -> Double { sqrt(dot(a, a)) }
    private static func normalized(_ a: (x: Double, y: Double, z: Double)) -> (x: Double, y: Double, z: Double) { let n = max(length(a), 1e-12); return (a.x/n, a.y/n, a.z/n) }
    private static func subtract(_ a: (x: Double, y: Double, z: Double), scale b: (x: Double, y: Double, z: Double), by s: Double) -> (x: Double, y: Double, z: Double) { (a.x-b.x*s, a.y-b.y*s, a.z-b.z*s) }
}
