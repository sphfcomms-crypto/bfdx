using UnityEngine;

namespace Kilnfall
{
    public sealed class Breakable : MonoBehaviour
    {
        public const int Layer = 8;
        public TargetKind Kind { get; private set; }

        KilnGame game;
        Rigidbody body;
        Vector3 rest;

        public void Initialize(KilnGame owner, TargetKind kind)
        {
            game = owner;
            Kind = kind;
            rest = transform.position;
            gameObject.layer = Layer;
            var collider = gameObject.AddComponent<BoxCollider>();
            collider.size = new Vector3(.97f, 1, .97f);
            body = gameObject.AddComponent<Rigidbody>();
            body.mass = kind == TargetKind.Stone ? 3.4f : kind == TargetKind.Wood ? 1.45f : .82f;
            body.interpolation = RigidbodyInterpolation.Interpolate;
            body.maxAngularVelocity = 12;
            body.Sleep();
        }

        public void Wake() { body.WakeUp(); }

        public void Push(Vector3 outward, float strength)
        {
            var impulse = (outward.normalized + Vector3.up * .37f + Vector3.forward * .2f);
            body.AddForce(impulse * (strength * 5.4f), ForceMode.Impulse);
        }

        void FixedUpdate()
        {
            if (!game.CanCollapse) return;
            Vector3 p = body.position;
            if (rest.y - p.y > .48f || (p - rest).sqrMagnitude > 1.38f ||
                Vector3.Dot(transform.up, Vector3.up) < .49f)
                game.Break(this);
        }

        void OnCollisionEnter(Collision collision)
        {
            if (!game.CanCollapse || collision.gameObject.GetComponent<GlazeMarble>() != null) return;
            float limit = Kind == TargetKind.Stone ? 5.8f : Kind == TargetKind.Wood ? 4.6f : 3.4f;
            if (collision.relativeVelocity.sqrMagnitude > limit * limit) game.Break(this);
        }
    }
}
