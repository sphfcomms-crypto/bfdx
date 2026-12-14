using UnityEngine;

namespace Kilnfall
{
    public sealed class GlazeMarble : MonoBehaviour
    {
        KilnGame game;
        bool spent;
        public void Initialize(KilnGame owner) { game = owner; }

        void OnCollisionEnter(Collision hit)
        {
            if (spent || !game) return;
            spent = true;
            game.Impact(hit.gameObject.GetComponent<Breakable>(), hit.GetContact(0).point);
            gameObject.SetActive(false);
            Destroy(gameObject);
        }
    }
}
